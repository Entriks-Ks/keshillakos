"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.kosovoLocations = void 0;
exports.citySlug = citySlug;
exports.kosovoLocations = {
    slug: 'kosovo',
    name: ['Kosovë', 'Kosovo'],
    cities: [
        ['Prishtinë', 'Pristina'], ['Prizren', 'Prizren'], ['Pejë', 'Peja'],
        ['Gjakovë', 'Gjakova'], ['Ferizaj', 'Ferizaj'], ['Gjilan', 'Gjilan'], ['Mitrovicë', 'Mitrovica'],
        // Append only: preserve the original names, slugs and ordering above.
        // Source: https://smial.rks-gov.net/inst/municipalitieslist.aspx?index=4
        ['Deçan', 'Decan'], ['Gllogoc', 'Gllogoc'], ['Dragash', 'Dragash'],
        ['Istog', 'Istog'], ['Kaçanik', 'Kacanik'], ['Klinë', 'Klina'],
        ['Fushë Kosovë', 'Fushe Kosove'], ['Kamenicë', 'Kamenica'], ['Leposaviq', 'Leposaviq'],
        ['Lipjan', 'Lipjan'], ['Novobërdë', 'Novoberda'], ['Obiliq', 'Obiliq'],
        ['Rahovec', 'Rahovec'], ['Podujevë', 'Podujeva'], ['Skënderaj', 'Skenderaj'],
        ['Shtime', 'Shtime'], ['Shtërpcë', 'Shterpce'], ['Suharekë', 'Suhareka'],
        ['Viti', 'Viti'], ['Vushtrri', 'Vushtrri'], ['Zubin Potok', 'Zubin Potok'],
        ['Zveçan', 'Zvecan'], ['Malishevë', 'Malisheva'], ['Junik', 'Junik'],
        ['Mamushë', 'Mamusha'], ['Hani i Elezit', 'Hani i Elezit'], ['Graçanicë', 'Gracanica'],
        ['Ranillug', 'Ranillug'], ['Partesh', 'Partesh'], ['Kllokot', 'Kllokot'],
        ['Mitrovicë e Veriut', 'North Mitrovica'],
    ],
};
function citySlug(en) {
    return en.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}
//# sourceMappingURL=kosovoLocations.js.map