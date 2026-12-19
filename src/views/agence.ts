import { clear, h } from '../util';

const quote = (...t: string[]) => h('blockquote', {}, ...t.flatMap((x, i) => (i ? [h('br'), x] : [x])));
const member = (name: string, role: string, text: string[], spec: string, extra?: string) =>
  h('article', { class: 'member' }, h('h3', {}, name), h('div', { class: 'role' }, role), ...text.map((t) => h('p', {}, t)), h('p', {}, h('b', {}, 'Spécialité : '), spec), extra ? h('p', {}, h('b', {}, 'Devise personnelle : '), extra) : null);
const domain = (b: string, t: string) => h('li', {}, h('b', {}, `${b} : `), t);

export function renderAgence(container: HTMLElement) {
  clear(container);
  container.append(
    h('div', { class: 'view prose' },
      h('h1', {}, 'L’agence'),
      quote('Aucun contrat n’est impossible. Aucun plan n’est raisonnable.'),

      h('h2', {}, 'Qui est ATERRE ?'),
      h('p', {}, 'Dans Stanton et au-delà, les grandes corporations, les armées et les autorités locales ont chacune leurs propres règles. Mais certains problèmes, aucune institution ne veut officiellement s’en charger : transport de marchandises sensibles, extraction de personnel en zone hostile, récupération de matériel abandonné, protection de convois, sauvetages, interventions derrière les lignes ennemies…'),
      h('p', {}, 'C’est dans cet univers qu’est née ', h('b', {}, 'ATERRE – Agence Tout Risque'), '. Fondée par un groupe d’individus aussi compétents qu’imprévisibles, l’agence s’est vite forgé une réputation : là où les autres voient une mission suicidaire, ATERRE voit une opportunité. Là où les autres établissent un plan sur six mois, ATERRE préfère improviser en trente secondes.'),
      h('p', {}, 'Et quand tout semble perdu, il reste toujours une solution… généralement accompagnée d’une explosion, d’un vaisseau volé ou d’une idée de Raizhir.'),

      h('h2', {}, 'Notre philosophie'),
      h('p', {}, 'ATERRE n’est ni une armée, ni une corporation, ni une simple bande de mercenaires. C’est une famille de pilotes, de combattants, de mécaniciens, de logisticiens et de spécialistes de l’imprévu. Trois règles la tiennent debout :'),
      h('h3', {}, 'La loyauté avant tout'), h('p', {}, 'On ne laisse jamais un membre derrière soi.'),
      h('h3', {}, 'Le contrat est sacré'), h('p', {}, 'Une mission acceptée est menée à son terme.'),
      h('h3', {}, 'L’improvisation est une spécialité'), h('p', {}, 'Si le plan ne fonctionne pas, on en invente un autre. Si celui-ci échoue, on fait exploser quelque chose.'),
      quote('Nous ne promettons pas que tout se passera bien. Nous promettons que nous trouverons un moyen.'),

      h('h2', {}, 'Les trois piliers'),
      member('Madochi « Hannibal »', 'Le Chef', ['Fondateur et commandant de l’agence. Madochi dirige les opérations, prend les décisions importantes et garde une vision d’ensemble quand tout part en vrille. Stratège dans l’âme, il transforme une situation désespérée en opération réalisable. Mais commander une bande aussi explosive demande parfois plus de patience que de compétences militaires.'], 'prendre une mission impossible et convaincre tout le monde qu’elle était parfaitement maîtrisée depuis le début.'),
      member('Razi3L « Futé »', 'Le Second', ['Bras droit de Madochi et pilier opérationnel de l’agence. Fiable, impliqué et toujours prêt à se jeter dans l’action, il assure la continuité du commandement quand Madochi n’est pas disponible. Mais son calme apparent ne garantit absolument pas que les opérations resteront raisonnables.'], 'faire avancer les opérations, garder l’équipe soudée et transformer les mauvaises situations en réussites.'),
      member('Raizhir « Looping »', 'Le troisième homme', ['L’élément imprévisible de la bande, celui dont les idées font hésiter même les plus téméraires. Un plan classique ? Trop simple. Une approche discrète ? Pas assez amusante. Une opération avec un risque de destruction totale ? Là, Raizhir commence à s’intéresser sérieusement au dossier. Il lui arrive de proposer une idée si absurde qu’elle finit par fonctionner.'], 'l’improvisation, l’improbable et les solutions que personne n’aurait osé envisager.'),
      member('Midori « Barracuda »', 'Le Sergent, spécialiste de l’action', ['Sergent de l’agence et quatrième membre de cette joyeuse équipe, Midori, connu sous le célèbre surnom de Barracuda, est un élément incontournable des opérations ATERRE. Quand les discussions s’éternisent et que les plans deviennent trop compliqués, Barracuda préfère généralement passer à l’action. Habitué aux situations tendues, il apporte à l’équipe son expérience, sa détermination et son tempérament de sergent.', 'Sur le terrain, il sait se faire entendre et n’hésite pas à remettre un peu d’ordre lorsque les opérations commencent à ressembler davantage à une fête de famille qu’à une intervention organisée. Mais derrière son sérieux militaire se cache un membre parfaitement capable de suivre les idées les plus improbables de ses compagnons.'], 'le commandement sur le terrain, le soutien opérationnel et les interventions musclées. Quand Barracuda entre en scène, mieux vaut éviter de se trouver sur son chemin.'),
      member('Kazarus « Père Castor »', 'Le Cinquième Homme, soutien émotionnel de l’agence', ['Cinquième membre officiel d’ATERRE, Kazarus, affectueusement surnommé Père Castor, occupe une fonction absolument essentielle au sein de l’agence : le soutien émotionnel et psychologique de cette bande d’individus difficilement classables. Dans une organisation où les explosions sont parfois considérées comme des solutions diplomatiques, où les plans changent toutes les trente secondes et où Raizhir peut provoquer une crise existentielle rien qu’en exposant une idée, la présence de Kazarus est devenue indispensable.', 'Il est celui qui écoute, rassure, apaise les tensions et tente de maintenir un semblant de stabilité mentale au sein de l’équipe. Véritable pilier moral de l’agence, Père Castor rappelle aux autres que derrière chaque pilote, chaque combattant et chaque mécanicien se cache un être humain qui mérite parfois un peu de réconfort. Il n’est peut-être pas celui qui tire le premier, ni celui qui commande l’assaut, mais il est probablement celui qui empêche les autres de finir internés après une opération particulièrement mouvementée.'], 'le soutien moral, la médiation, les discussions interminables et la reconstruction psychologique des membres après une mission qui aurait normalement dû être annulée dès le briefing.', '« Allez, les enfants… racontez à Père Castor ce qui s’est encore passé. »'),

      h('h2', {}, 'Nos domaines d’intervention'),
      h('p', {}, 'Partout où compétence, courage et folie contrôlée sont nécessaires :'),
      h('ul', {},
        domain('Opérations militaires', 'soutien armé, sécurisation et interventions en territoire hostile.'),
        domain('Transport et logistique', 'acheminement de marchandises, escortes et ravitaillement.'),
        domain('Récupération', 'extraction de matériel, récupération d’épaves et opérations sensibles.'),
        domain('Sauvetage', 'assistance aux pilotes, extraction de personnel et évacuations d’urgence.'),
        domain('Exploration', 'reconnaissance, recherche de sites et opérations en territoire inconnu.'),
        domain('Missions spéciales', 'tout ce qui commence par « normalement, c’est impossible ».')),
      h('p', {}, 'Aucune mission n’est trop complexe, à condition que la récompense soit intéressante et que l’équipe soit motivée.'),

      h('h2', {}, 'Une réputation qui voyage'),
      h('p', {}, 'Dans les bars de Lorville, les stations orbitales et les comptoirs indépendants, le nom d’ATERRE commence à circuler. Certains racontent avoir vu l’agence débarquer avec une organisation militaire impressionnante. D’autres affirment avoir surtout vu cinq individus discuter d’un plan autour d’une caisse de matériel, avant de partir dans une direction totalement différente.'),
      h('p', {}, 'Les témoignages divergent. Mais une chose est certaine : quand ATERRE accepte un contrat, rien ne se passe comme prévu. Et pourtant, étrangement, le travail finit généralement par être fait.'),

      h('h2', {}, 'Le serment ATERRE'),
      quote('Nous sommes ATERRE.', 'Nous ne sommes pas les plus nombreux.', 'Nous ne sommes pas toujours les plus disciplinés.'),
      quote('Nous ne sommes certainement pas les plus raisonnables, mais nous sommes une équipe !'),
      quote('Nous volons ensemble, combattons ensemble et sortons ensemble des pires situations.'),
      h('p', {}, 'Une mission impossible ? Nous prenons.', h('br'), 'Un équipage en difficulté ? Nous intervenons.', h('br'), 'Un plan complètement fou ? Nous sommes probablement déjà en route.'),
      quote('On ne sait pas comment ils vont faire. Mais ils vont le faire.'),
      h('p', { class: 'muted small' }, '© 2026 ATERRE — Agence Tout Risque. Site communautaire non officiel. Star Citizen® est une marque de Cloud Imperium Rights LLC. Les prix sont indicatifs et changent à chaque patch.'),
    ),
  );
}
