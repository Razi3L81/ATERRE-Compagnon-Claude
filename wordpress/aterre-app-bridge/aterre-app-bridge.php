<?php
/**
 * Plugin Name: ATERRE – App Bridge (ATERRE Compagnon)
 * Description: Passerelle REST pour l'application Windows ATERRE Compagnon : calage du Hangar exécutif, code de parrainage, liste des plugins ATERRE actifs, choix des modules envoyés à l'app (Réglages → ATERRE Compagnon), passerelle Trade Route, métadonnées Loot (catégories, compteurs, lieux) et synchronisation de la progression Wikelo.
 * Version: 1.3.0
 * Requires PHP: 7.4
 * Author: ATERRE
 * License: GPL-2.0-or-later
 */
if (!defined('ABSPATH')) exit;

require_once __DIR__ . '/includes/modules.php';
require_once __DIR__ . '/includes/trade.php';

/** Réponse JSON avec ETag : l'application reçoit un 304 quand rien n'a changé. */
function aterre_bridge_json(WP_REST_Request $req, array $payload, int $max_age = 60) {
    $etag = '"' . md5(wp_json_encode($payload)) . '"';
    $headers = ['ETag' => $etag, 'Cache-Control' => 'public, max-age=' . $max_age];
    if (trim((string) $req->get_header('if-none-match')) === $etag) {
        return new WP_REST_Response(null, 304, $headers);
    }
    $res = rest_ensure_response($payload);
    foreach ($headers as $k => $v) $res->header($k, $v);
    return $res;
}


/** Plugins ATERRE actifs (nom + version) : l'app s'en sert pour rafraîchir ses données quand le site change. */
function aterre_bridge_plugins(): array {
    $cached = get_transient('aterre_bridge_plugins');
    if (is_array($cached)) return $cached;
    if (!function_exists('get_plugins')) require_once ABSPATH . 'wp-admin/includes/plugin.php';
    $active = (array) get_option('active_plugins', []);
    if (is_multisite()) $active = array_merge($active, array_keys((array) get_site_option('active_sitewide_plugins', [])));
    $out = [];
    foreach (get_plugins() as $file => $d) {
        if (!in_array($file, $active, true)) continue;
        $name = (string) ($d['Name'] ?? '');
        if (stripos($name, 'ATERRE') !== 0 && stripos($file, 'aterre') === false && stripos($file, 'sc-craft') === false) continue;
        $dir = dirname($file);
        $out[] = [
            'slug'    => $dir === '.' ? basename($file, '.php') : $dir,
            'name'    => wp_strip_all_tags($name),
            'version' => (string) ($d['Version'] ?? ''),
        ];
    }
    set_transient('aterre_bridge_plugins', $out, 10 * MINUTE_IN_SECONDS);
    return $out;
}
foreach (['activated_plugin', 'deactivated_plugin', 'upgrader_process_complete'] as $aterre_hook) {
    add_action($aterre_hook, function () { delete_transient('aterre_bridge_plugins'); });
}

add_action('rest_api_init', function () {

    /* 1. Calage du Hangar exécutif (public) : GET /wp-json/aterre/v1/hangar */
    $hangar = function () {
        $o = get_option('aterre_hangar', []);
        if (!is_array($o)) $o = [];
        return [
            'epoch'  => !empty($o['epoch']) ? (int) $o['epoch'] : null,
            'cycle'  => function_exists('aterre_hangar_cycle_ms') ? (int) aterre_hangar_cycle_ms() : 11100699,
            'cal_at' => !empty($o['cal_at']) ? (int) $o['cal_at'] * 1000 : null,
            'patch'  => sanitize_text_field((string) ($o['patch'] ?? '')),
        ];
    };
    register_rest_route('aterre/v1', '/hangar', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) use ($hangar) { return aterre_bridge_json($req, $hangar()); },
    ]);

    /* 2. Configuration de l'app (public) : codes de parrainage + calage Hangar */
    register_rest_route('aterre/v1', '/app-config', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) use ($hangar) {
            $codes = function_exists('aterre_ref_codes') ? array_values(aterre_ref_codes()) : [];
            return aterre_bridge_json($req, ['referral' => $codes, 'hangar' => $hangar(), 'plugins' => aterre_bridge_plugins()]);
        },
    ]);

    /* 3. Métadonnées Loot (public) : catégories, compteurs, liste des lieux */
    register_rest_route('aterre/v1', '/loot-meta', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) {
            $records = get_option('atsc_records', []);
            if (!is_array($records)) $records = [];
            $cats = [];
            foreach ($records as $r) {
                if (!is_array($r) || empty($r['item_name'])) continue;
                $c = trim((string) ($r['category'] ?? ''));
                if ($c !== '') $cats[$c] = $c;
            }
            natcasesort($cats);

            $locs = function_exists('atsc_merged_locations') ? atsc_merged_locations() : [];
            $locations = [];
            foreach ((array) $locs as $l) {
                if (!is_array($l) || empty($l['name'])) continue;
                $locations[] = [
                    'name'   => (string) $l['name'],
                    'type'   => (string) ($l['type'] ?? ''),
                    'system' => (string) ($l['system'] ?? ''),
                    'parent' => (string) ($l['parent'] ?? ''),
                ];
            }
            usort($locations, function ($a, $b) { return strnatcasecmp($a['name'], $b['name']); });

            $store = function_exists('atsc_get_spawn_store') ? atsc_get_spawn_store() : [];
            $spawns = (int) ($store['meta']['count'] ?? 0);

            return aterre_bridge_json($req, [
                'categories' => array_values($cats),
                'stats'      => ['fiches' => count($records), 'lieux' => count($locations), 'spawns' => $spawns],
                'locations'  => $locations,
            ], 300);
        },
    ]);

    /* 4. Progression Wikelo V2 (authentifié : mots de passe d'application WordPress, HTTPS) */
    $done_meta  = defined('ATERRE_WKT_USER_DONE') ? ATERRE_WKT_USER_DONE : 'aterre_wkt_user_done';
    $items_meta = defined('ATERRE_WKT_USER_ITEMS') ? ATERRE_WKT_USER_ITEMS : 'aterre_wkt_user_items';
    $read = function ($uid) use ($done_meta, $items_meta) {
        $d = get_user_meta($uid, $done_meta, true);
        $i = get_user_meta($uid, $items_meta, true);
        return ['done' => is_array($d) && $d ? $d : (object) [], 'items' => is_array($i) && $i ? $i : (object) []];
    };

    register_rest_route('aterre/v2', '/wikelo/progress', [
        [
            'methods' => 'GET',
            'permission_callback' => function () { return is_user_logged_in(); },
            'callback' => function () use ($read) {
                $uid = get_current_user_id();
                return rest_ensure_response(['user_id' => $uid] + $read($uid));
            },
        ],
        [
            'methods' => 'POST',
            'permission_callback' => function () { return is_user_logged_in(); },
            'args' => [
                'mode' => [
                    'default' => 'merge',
                    'sanitize_callback' => 'sanitize_text_field',
                    'validate_callback' => function ($v) { return in_array($v, ['merge', 'replace'], true); },
                ],
            ],
            'callback' => function (WP_REST_Request $req) use ($done_meta, $items_meta, $read) {
                $uid  = get_current_user_id();
                $mode = (string) $req->get_param('mode');
                $body = $req->get_json_params();
                if (!is_array($body)) $body = [];

                if (isset($body['done']) && is_array($body['done'])) {
                    $cur = $mode === 'merge' ? get_user_meta($uid, $done_meta, true) : [];
                    if (!is_array($cur)) $cur = [];
                    foreach ($body['done'] as $cid => $flag) {
                        $cid = (int) $cid;
                        if ($cid <= 0) continue;
                        if ($flag) $cur[$cid] = 1; else unset($cur[$cid]);
                    }
                    update_user_meta($uid, $done_meta, $cur);
                }

                if (isset($body['items']) && is_array($body['items'])) {
                    $cur = $mode === 'merge' ? get_user_meta($uid, $items_meta, true) : [];
                    if (!is_array($cur)) $cur = [];
                    foreach ($body['items'] as $name => $qty) {
                        $name = sanitize_text_field((string) $name);
                        if ($name === '' || mb_strlen($name) > 160) continue;
                        $qty = max(0, min(999999, (int) $qty));
                        if ($qty > 0) $cur[$name] = $qty; else unset($cur[$name]);
                    }
                    update_user_meta($uid, $items_meta, $cur);
                }
                return rest_ensure_response(['ok' => true] + $read($uid));
            },
        ],
    ]);
});
