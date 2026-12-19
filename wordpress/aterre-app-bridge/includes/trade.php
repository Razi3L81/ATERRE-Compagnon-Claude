<?php
if (!defined('ABSPATH')) exit;

/* ----------------------------------------------------------------------
   Trade Route (plugin « ATERRE - TRADE ROUTE ») : passerelle REST pour l'app.
   N'ajoute rien si le plugin est absent et ne modifie pas ses fichiers.
   GET /wp-json/aterre/v1/trade/meta
   GET /wp-json/aterre/v1/trade/search?scu=&budget=&system=&mode=&commodity_id=&max_age_h=&require_stock=&legal_only=
   ---------------------------------------------------------------------- */

add_action('rest_api_init', function () {
    if (!class_exists('UEXTR_Market') || !class_exists('UEXTR_Routes') || !class_exists('UEXTR_Options')) return;

    register_rest_route('aterre/v1', '/trade/meta', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) {
            $m = UEXTR_Market::get();
            if (is_wp_error($m)) return new WP_REST_Response(['message' => $m->get_error_message()], 502);
            $vehicles = UEXTR_Market::get_vehicles();
            if (is_wp_error($vehicles)) $vehicles = [];

            $systems = array_values(array_unique(array_filter(array_column($m['terminals'], 'system'))));
            sort($systems);
            $commodities = [];
            foreach ($m['commodities'] as $c) {
                $commodities[] = ['id' => (int) $c['id'], 'name' => (string) $c['name'], 'legal' => !empty($c['legal'])];
            }
            usort($commodities, function ($a, $b) { return strcasecmp($a['name'], $b['name']); });

            return aterre_bridge_json($req, [
                'systems' => $systems, 'commodities' => $commodities, 'vehicles' => $vehicles,
                'fetched_at' => date_i18n('H:i', $m['fetched_at']),
            ], 300);
        },
    ]);

    register_rest_route('aterre/v1', '/trade/search', [
        'methods' => 'GET', 'permission_callback' => '__return_true',
        'callback' => function (WP_REST_Request $req) {
            $mode = sanitize_key((string) $req->get_param('mode'));
            $m = UEXTR_Market::get();
            if (is_wp_error($m)) return new WP_REST_Response(['message' => $m->get_error_message()], 502);
            $o = UEXTR_Options::get();
            $age = $req->get_param('max_age_h');
            $routes = UEXTR_Routes::compute($m, [
                'scu'           => max(1, min(2000, (int) $req->get_param('scu'))),
                'budget'        => max(0, min(1000000000, (int) $req->get_param('budget'))),
                'system'        => sanitize_text_field((string) $req->get_param('system')),
                'commodity_id'  => (int) $req->get_param('commodity_id'),
                'max_age_h'     => ($age !== null && $age !== '') ? max(0, (int) $age) : 0,
                'require_stock' => !empty($req->get_param('require_stock')),
                'legal_only'    => !empty($req->get_param('legal_only')),
                'max'           => $o['max_results'],
                'fresh_h'       => $o['cache_fresh_h'],
                'mode'          => in_array($mode, ['single', 'multi'], true) ? $mode : 'single',
            ]);
            $res = rest_ensure_response(['routes' => $routes, 'fetched_at' => date_i18n('H:i', $m['fetched_at']), 'count' => count($routes)]);
            $res->header('Cache-Control', 'no-store');
            return $res;
        },
    ]);
});
