// AldenIOs – Einkaufswörterbuch Deutsch ↔ Schwedisch
// Je Zeile: Bereich | deutsche Formen | schwedische Formen. Die erste Form wird angezeigt, die übrigen werden nur erkannt.
const RAW = `
veg|Eier,Ei|Ägg
veg|Zwiebeln,Zwiebel|Lök
veg|Rote Zwiebeln,Rote Zwiebel,Zwiebeln rot,Zwiebel rot|Rödlök,Röd lök,Lök röd,Röda lökar
veg|Schalotten,Schalotte|Schalottenlök
veg|Frühlingszwiebeln,Frühlingszwiebel,Lauchzwiebeln|Salladslök
veg|Knoblauch,Knoblauchzehen,Knoblauchzehe|Vitlök,Vitlöksklyftor
veg|Kartoffeln,Kartoffel|Potatis
veg|Süßkartoffeln,Süßkartoffel|Sötpotatis
veg|Karotten,Karotte,Möhren,Möhre|Morötter,Morot
veg|Pastinaken,Pastinake|Palsternacka,Palsternackor
veg|Sellerie,Knollensellerie|Rotselleri
veg|Staudensellerie,Selleriestangen,Selleriestange|Blekselleri,Selleristjälk,Selleristjälkar
veg|Lauch,Porree|Purjolök
veg|Tomaten,Tomate|Tomater,Tomat
veg|Cocktailtomaten,Kirschtomaten|Körsbärstomater
veg|Gurke,Gurken,Salatgurke|Gurka
veg|Paprika|Paprika
veg|Zucchini|Zucchini,Squash
veg|Aubergine,Auberginen|Aubergine
veg|Brokkoli|Broccoli
veg|Blumenkohl|Blomkål
veg|Weißkohl|Vitkål
veg|Rotkohl|Rödkål
veg|Rosenkohl|Brysselkål
veg|Spinat,Blattspinat|Spenat
veg|Salat,Kopfsalat|Sallad,Huvudsallad
veg|Feldsalat|Mâchesallad,Vårklynne
veg|Rucola|Ruccola,Rucola
veg|Eisbergsalat|Isbergssallad
veg|Champignons,Champignon|Champinjoner,Champinjon
veg|Pilze,Pilz|Svamp
veg|Pfifferlinge,Pfifferling|Kantareller,Kantarell
veg|Steinpilze,Steinpilz|Karljohansvamp
veg|Kürbis,Hokkaido,Hokkaidokürbis|Pumpa,Hokkaidopumpa
veg|Mais|Majs
veg|Erbsen|Ärtor,Gröna ärtor
veg|Grüne Bohnen,Prinzessbohnen|Haricots verts,Gröna bönor
veg|Avocado,Avocados|Avokado,Avocado
veg|Ingwer|Ingefära
veg|Chili,Chilischote,Chilischoten|Chili,Chilifrukt
veg|Rote Bete|Rödbetor,Rödbeta
veg|Radieschen|Rädisor
veg|Suppengrün|Soppgrönsaker
veg|Petersilie|Persilja
veg|Basilikum|Basilika
veg|Schnittlauch|Gräslök
veg|Dill|Dill
veg|Koriander,Koriandergrün|Koriander
veg|Thymian|Timjan
veg|Rosmarin|Rosmarin
veg|Salbei|Salvia
veg|Minze|Mynta
veg|Äpfel,Apfel|Äpplen,Äpple
veg|Birnen,Birne|Päron
veg|Bananen,Banane|Bananer,Banan
veg|Orangen,Orange|Apelsiner,Apelsin
veg|Mandarinen,Mandarine,Clementinen|Clementiner,Mandariner
veg|Zitronen,Zitrone|Citroner,Citron
veg|Limetten,Limette,Lime|Lime,Limefrukt
veg|Weintrauben,Trauben|Vindruvor,Druvor
veg|Erdbeeren,Erdbeere|Jordgubbar
veg|Himbeeren|Hallon
veg|Heidelbeeren,Blaubeeren|Blåbär
veg|Mango|Mango
veg|Ananas|Ananas
veg|Kiwi,Kiwis|Kiwi
veg|Melone,Wassermelone|Melon,Vattenmelon
veg|Obst|Frukt
veg|Gemüse|Grönsaker
bread|Brot|Bröd
bread|Brötchen|Frallor,Fralla,Småfranska
bread|Toast,Toastbrot|Rostbröd,Formbröd
bread|Baguette|Baguette
bread|Ciabatta|Ciabatta
bread|Knäckebrot|Knäckebröd
bread|Burgerbrötchen,Burgerbuns|Hamburgerbröd
bread|Tortillas,Tortilla,Wraps,Wrap|Tortillabröd,Tortilla,Wraps
bread|Tacobrot|Tacobröd
bread|Pita,Pitabrot|Pitabröd
bread|Kuchen|Kaka,Tårta
bread|Zimtschnecken|Kanelbullar,Kanelbulle
cool|Milch|Mjölk
cool|Buttermilch|Kärnmjölk
cool|Butter|Smör
cool|Margarine|Margarin
cool|Sahne|Vispgrädde,Grädde
cool|Kochsahne|Matlagningsgrädde
cool|Crème fraîche,Creme fraiche,Crème fraiche|Crème fraiche,Creme fraiche
cool|Saure Sahne,Schmand|Gräddfil
cool|Joghurt|Yoghurt
cool|Griechischer Joghurt|Turkisk yoghurt
cool|Quark|Kvarg
cool|Frischkäse|Färskost
cool|Kräuterfrischkäse|Örtfärskost
cool|Dickmilch|Filmjölk
cool|Tofu|Tofu
cool|Hummus|Hummus
cool|Hefe,Frische Hefe|Jäst
cool|Maultaschen|Maultaschen
cool|Pesto|Pesto
cool|Blätterteig|Smördeg
cool|Pizzateig|Pizzadeg
cool|Gnocchi|Gnocchi
sweets|Schokolade|Choklad
sweets|Chips|Chips
sweets|Gummibärchen|Gummibjörnar,Godis
sweets|Kekse,Keks|Kex,Kakor
sweets|Nüsse|Nötter
sweets|Erdnüsse|Jordnötter
sweets|Mandeln,Gemahlene Mandeln|Mandlar,Mandelmjöl
sweets|Popcorn|Popcorn
sweets|Salzstangen|Saltstänger
sweets|Lakritz|Lakrits
sweets|Kürbiskerne|Pumpafrön
sweets|Sonnenblumenkerne|Solrosfrön
breakfast|Müsli|Müsli,Musli
breakfast|Haferflocken|Havregryn
breakfast|Cornflakes|Cornflakes
breakfast|Kaffee|Kaffe
breakfast|Tee|Te
breakfast|Kakao,Kakaopulver|Kakao,O'boy
breakfast|Honig|Honung
breakfast|Marmelade|Sylt,Marmelad
breakfast|Preiselbeermarmelade,Preiselbeeren|Lingonsylt
breakfast|Nutella|Nutella
breakfast|Erdnussbutter|Jordnötssmör
staples|Mehl,Weizenmehl|Vetemjöl,Mjöl
staples|Pastamehl,Hartweizengrieß|Durumvetemjöl
staples|Spätzlemehl|Spätzlemjöl
staples|Zucker|Socker,Strösocker
staples|Brauner Zucker,Zucker braun|Farinsocker,Brunt socker,Socker brun
staples|Puderzucker|Florsocker
staples|Gelierzucker|Syltsocker
staples|Vanillezucker|Vaniljsocker
staples|Backpulver|Bakpulver
staples|Natron|Bikarbonat
staples|Speisestärke,Maisstärke|Maizena,Majsstärkelse
staples|Paniermehl,Semmelbrösel|Ströbröd
staples|Reis|Ris
staples|Basmatireis|Basmatiris
staples|Risottoreis|Risottoris,Avorioris
staples|Nudeln,Pasta|Pasta
staples|Spaghetti|Spagetti,Spaghetti
staples|Penne|Penne
staples|Fusilli|Fusilli
staples|Lasagneplatten|Lasagneplattor
staples|Asianudeln,Mie-Nudeln|Äggnudlar,Nudlar
staples|Couscous|Couscous
staples|Bulgur|Bulgur
staples|Quinoa|Quinoa
staples|Linsen,Rote Linsen|Linser,Röda linser
staples|Polenta|Polenta
deli|Käse|Ost
deli|Geriebener Käse,Reibekäse|Riven ost
deli|Parmesan|Parmesan,Parmesanost
deli|Mozzarella|Mozzarella
deli|Feta,Fetakäse|Fetaost,Feta
deli|Halloumi,Grillkäse|Halloumi,Grillost
deli|Gouda|Gouda
deli|Cheddar|Cheddar
deli|Wurst|Korv
deli|Falukorv|Falukorv
deli|Würstchen,Wiener|Prinskorv,Wienerkorv
deli|Salami|Salami
deli|Chorizo|Chorizo
deli|Schinken,Kochschinken|Skinka,Kokt skinka
deli|Parmaschinken|Parmaskinka,Lufttorkad skinka
deli|Aufschnitt|Pålägg
meat|Hackfleisch,Hack|Köttfärs,Färs
meat|Hackfleisch gemischt,Gemischtes Hack|Blandfärs
meat|Rinderhack|Nötfärs
meat|Hähnchen,Huhn|Kyckling
meat|Hähnchenbrust,Hähnchenbrustfilet|Kycklingfilé,Kycklingbröst
meat|Hähnchenschenkel|Kycklinglår
meat|Pute,Putenbrust|Kalkon,Kalkonfilé
meat|Rindfleisch|Nötkött
meat|Rinderbraten|Nötstek
meat|Rouladen,Rouladenscheiben|Rulader
meat|Schweinefleisch|Fläskkött
meat|Schweinefilet|Fläskfilé
meat|Schnitzel|Schnitzel
meat|Veggie-Schnitzel|Vegoschnitzel
meat|Bacon,Baconstreifen|Bacon
meat|Speck,Speckwürfel|Sidfläsk,Bacontärningar
meat|Lachsfilet,Lachs|Laxfilé,Lax,Laxfile
meat|Fisch,Fischfilet|Fisk,Fiskfilé
meat|Kabeljau|Torsk
meat|Garnelen|Räkor
meat|Thunfisch|Tonfisk
meat|Hirschrücken|Hjortrygg
pantry|Salz|Salt
pantry|Pfeffer|Peppar
pantry|Paprikapulver|Paprikapulver
pantry|Curry,Currypulver,Mildes Curry|Curry,Mild curry
pantry|Scharfes Curry|Stark curry
pantry|Currypaste|Currypasta
pantry|Garam Masala|Garam masala
pantry|Zimt|Kanel
pantry|Kardamom|Kardemumma
pantry|Kreuzkümmel|Spiskummin
pantry|Oregano|Oregano
pantry|Lorbeerblätter,Lorbeerblatt|Lagerblad
pantry|Muskat|Muskot
pantry|Vanille,Vanilleschote|Vanilj,Vaniljstång
pantry|Tacogewürz|Tacokrydda
pantry|Kebabgewürz|Kebabkrydda
pantry|Gewürze,Gewürz|Kryddor,Krydda
pantry|Olivenöl|Olivolja
pantry|Rapsöl,Öl,Sonnenblumenöl|Rapsolja,Olja
pantry|Essig|Ättika,Vinäger
pantry|Balsamico,Balsamicoessig|Balsamvinäger,Balsamico
pantry|Apfelessig|Äppelcidervinäger
pantry|Brühe,Gemüsebrühe|Buljong,Grönsaksbuljong
pantry|Hühnerbrühe|Hönsbuljong,Kycklingbuljong
pantry|Rinderbrühe,Rinderfond|Köttbuljong,Kalvfond,Oxfond
pantry|Fond|Fond
pantry|Sojasauce,Sojasoße|Soja,Sojasås
pantry|Fischsauce|Fisksås
pantry|Sriracha|Sriracha
pantry|Ketchup|Ketchup
pantry|Senf|Senap
pantry|Dijonsenf,Dijon Senf|Dijonsenap
pantry|Mayonnaise,Mayo|Majonnäs
pantry|Tomatenmark|Tomatpuré
pantry|Passierte Tomaten,Passata|Passerade tomater,Passata
pantry|Gehackte Tomaten,Tomaten gehackt,Dosentomaten|Krossade tomater
pantry|Kokosmilch|Kokosmjölk
pantry|Kidneybohnen|Kidneybönor
pantry|Weiße Bohnen|Vita bönor
pantry|Kichererbsen|Kikärtor
pantry|Gewürzgurken|Saltgurka,Ättiksgurka
pantry|Eingelegte Zwiebeln|Picklad lök,Syltlök
pantry|Oliven|Oliver
pantry|Kapern|Kapris
pantry|Thunfisch in Dose|Tonfisk på burk
pantry|Getrocknete Tomaten|Soltorkade tomater
pantry|Tom Kha Paste|Tom kha-pasta
pantry|Zuckersirup,Sirup|Sockerlag,Sirap
pantry|Maronen|Kastanjer
pantry|Limettensaft|Limejuice
pantry|Zitronensaft|Citronjuice,Pressad citron
drug|Zahnpasta|Tandkräm
drug|Zahnbürste|Tandborste
drug|Shampoo|Schampo
drug|Duschgel|Duschtvål
drug|Seife,Handseife|Tvål,Handtvål
drug|Deo|Deodorant,Deo
drug|Sonnencreme|Solkräm
drug|Windeln|Blöjor
drug|Feuchttücher|Våtservetter
drug|Pflaster|Plåster
drug|Wattepads|Bomullsrondeller
drug|Rasierer|Rakhyvel
home|Toilettenpapier,Klopapier|Toalettpapper
home|Küchenrolle,Küchenpapier|Hushållspapper
home|Taschentücher|Näsdukar
home|Spülmittel|Diskmedel
home|Spülmaschinentabs|Disktabletter
home|Waschmittel|Tvättmedel
home|Weichspüler|Sköljmedel
home|Müllbeutel|Soppåsar
home|Gefrierbeutel|Fryspåsar
home|Alufolie|Aluminiumfolie,Folie
home|Frischhaltefolie|Plastfolie
home|Backpapier|Bakplåtspapper
home|Küchengarn|Kökssnöre
home|Schwämme,Schwamm|Disksvampar,Disksvamp
home|Batterien|Batterier
home|Kerzen|Ljus,Stearinljus
home|Grillspieße,Spieße|Grillspett,Spett
drinks|Wasser,Mineralwasser|Vatten,Mineralvatten
drinks|Sprudel,Sprudelwasser|Kolsyrat vatten,Bubbelvatten
drinks|Apfelsaft|Äppeljuice
drinks|Orangensaft|Apelsinjuice
drinks|Saft|Saft,Juice
drinks|Cola|Cola
drinks|Limonade,Limo|Läsk
drinks|Bier|Öl
drinks|Rotwein|Rödvin
drinks|Weißwein|Vitt vin,Vitvin
drinks|Portwein|Portvin
drinks|Gin|Gin
drinks|Tonic,Tonic Water|Tonic
frozen|Fischstäbchen|Fiskpinnar
frozen|Pommes|Pommes frites
frozen|Tiefkühlerbsen|Frysta ärtor
frozen|Tiefkühlgemüse|Frysta grönsaker
frozen|Tiefkühlbeeren|Frysta bär
frozen|Eis,Eiscreme|Glass
frozen|Pizza,Tiefkühlpizza|Pizza,Fryst pizza
`;

// Eigenschaften, die hinter dem Artikel stehen dürfen („Zwiebel gelb“, „Lök gul“)
const ADJ = `
gelb|gul
rot|röd,röda
grün|grön,gröna
weiß|vit,vita
braun|brun
mehlig|mjölig
festkochend,fk,vorw. festkochend|fast
frisch|färsk,färska
getrocknet|torkad,torkade
gefroren|fryst,frysta
gemahlen|malen,malda
trocken|torr
groß|stor,stora
klein|liten,små
bio|eko,ekologisk
`;

const norm = (s) => String(s ?? '').trim().toLowerCase().replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
const split = (s) => s.split(',').map((x) => x.trim()).filter(Boolean);

export const WORDS = RAW.trim().split('\n').map((line, i) => {
  const [cat, de, sv] = line.split('|');
  return { id: `b${i}`, cat, de: split(de), sv: split(sv) };
});
const ADJS = ADJ.trim().split('\n').map((line, i) => { const [de, sv] = line.split('|'); return { id: `a${i}`, de: split(de), sv: split(sv) }; });

function indexOf(list) {
  const m = new Map();
  for (const w of list) for (const f of [...w.de, ...w.sv]) { const k = norm(f); if (!m.has(k)) m.set(k, w); }
  return m;
}
const BASE = indexOf(WORDS), ADJ_INDEX = indexOf(ADJS);

// Wörterbuch mit eigenen Ergänzungen (aus den Einstellungen, [{de, sv, cat?}])
export function makeDict(custom = []) {
  const own = custom.filter((w) => w && (w.de || w.sv)).map((w) => ({ id: `u:${norm(w.de || w.sv)}`, cat: w.cat, de: [w.de || w.sv], sv: [w.sv || w.de], own: true }));
  const idx = new Map(BASE);
  for (const w of own) for (const f of [...w.de, ...w.sv]) idx.set(norm(f), w);

  // Ein Name wird erkannt, wenn er ganz im Wörterbuch steht oder aus Artikel + bekannten Eigenschaften besteht
  function lookup(name) {
    const n = norm(name); if (!n) return null;
    const whole = idx.get(n);
    if (whole) return { word: whole, adjs: [] };
    const t = n.split(' ');
    for (let cut = t.length - 1; cut >= 1; cut--) {
      // Artikel vorne, Eigenschaften hinten („zwiebel gelb“)
      const head = idx.get(t.slice(0, cut).join(' '));
      const rest = parseAdjs(t.slice(cut));
      if (head && rest) return { word: head, adjs: rest };
      // Eigenschaften vorne, Artikel hinten („gul lök“, „rote zwiebeln“)
      const tail = idx.get(t.slice(t.length - cut).join(' '));
      const pre = parseAdjs(t.slice(0, t.length - cut));
      if (tail && pre) return { word: tail, adjs: pre };
    }
    return null;
  }
  function parseAdjs(tokens) {
    const out = [];
    for (let i = 0; i < tokens.length; i++) {
      const two = i + 1 < tokens.length ? ADJ_INDEX.get(`${tokens[i]} ${tokens[i + 1]}`) : null;
      if (two) { out.push(two); i++; continue; }
      const a = ADJ_INDEX.get(tokens[i]); if (!a) return null;
      out.push(a);
    }
    return out.sort((a, b) => a.id.localeCompare(b.id));
  }
  // Schlüssel zum Zusammenfassen: gleicher Artikel mit gleichen Eigenschaften, egal in welcher Sprache
  function keyOf(name) {
    const m = lookup(name);
    return m ? `${m.word.id}${m.adjs.map((a) => `+${a.id}`).join('')}` : `n:${norm(name)}`;
  }
  // Anzeige in der gewählten Sprache; Unbekanntes bleibt, wie es eingegeben wurde
  function display(name, lang) {
    const m = lookup(name); if (!m) return String(name ?? '').trim();
    const l = lang === 'sv' ? 'sv' : 'de';
    return [m.word[l][0], ...m.adjs.map((a) => a[l][0])].join(' ');
  }
  // Die eingegebene Form selbst behalten, wenn sie schon in der richtigen Sprache steht (z. B. „Zwiebel“ statt „Zwiebeln“)
  function shown(name, lang) {
    const m = lookup(name); if (!m) return String(name ?? '').trim();
    const l = lang === 'sv' ? 'sv' : 'de';
    const n = norm(name);
    if (!m.adjs.length && m.word[l].some((f) => norm(f) === n)) { const v = String(name).trim(); return v[0].toUpperCase() + v.slice(1); }
    return display(name, lang);
  }
  const catOf = (name) => lookup(name)?.word.cat || null;
  const both = (name) => { const m = lookup(name); return m && !m.adjs.length ? { de: m.word.de[0], sv: m.word.sv[0], own: !!m.word.own } : null; };
  return { lookup, keyOf, display: shown, catOf, both };
}

// Einheiten in der gewählten Sprache
const UNITS = [['TL', 'tsk'], ['EL', 'msk'], ['Stück', 'st'], ['Zehen', 'klyftor'], ['Zehe', 'klyfta'], ['Packung', 'förp'], ['Pck.', 'förp'], ['Dose', 'burk'], ['Dosen', 'burkar'], ['Bund', 'knippe'], ['Prise', 'nypa'], ['Becher', 'bägare'], ['Flasche', 'flaska'], ['Glas', 'burk'], ['Scheiben', 'skivor'], ['Tasse', 'kopp']];
export function unitIn(u, lang) {
  if (!u) return u;
  const n = norm(u), i = lang === 'sv' ? 1 : 0;
  const hit = UNITS.find((p) => norm(p[0]) === n || norm(p[1]) === n);
  return hit ? hit[i] : u;
}
