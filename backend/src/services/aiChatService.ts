import { GoogleGenerativeAI } from '@google/generative-ai'
import mongoose, { Types } from 'mongoose'
import { Category } from '../models/Category'
import { Subcategory } from '../models/Subcategory'
import { ServiceOffer } from '../models/ServiceOffer'
import { Service } from '../models/Service'
import { ProviderProfile } from '../models/ProviderProfile'
import { Expert } from '../models/Expert'
import { City } from '../models/City'
import { User } from '../models/User'
import { getProvidersPublicDetails } from './providerPublicService'

export type AiChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

export type RecommendedEntity = {
  id: string
  type: 'service' | 'expert' | 'category'
  title: string
  subtitle?: string
  category?: string
  location?: string
  price?: number
  rating?: number
  ratingCount?: number
  url: string
}

export type AiChatResult = {
  reply: string
  suggestedActions: string[]
  recommendedEntities: RecommendedEntity[]
}

function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

const STOP_WORDS = new Set([
  'dhe', 'per', 'nje', 'ne', 'te', 'me', 'po', 'jo', 'une', 'ti', 'ai', 'ajo',
  'neve', 'ju', 'ata', 'ato', 'kam', 'ke', 'ka', 'kemi', 'keni', 'kane',
  'jam', 'je', 'eshte', 'jemi', 'jeni', 'jane', 'nga', 'tek', 'ku', 'si',
  'cfare', 'pse', 'kur', 'sa', 'dua', 'duhet', 'kerkoj', 'ndihme', 'lutem',
  'the', 'and', 'for', 'with', 'in', 'on', 'at', 'a', 'an', 'is', 'are', 'to',
])

function extractTokens(text: string): string[] {
  return normalize(text)
    .split(/[^a-z0-9]+/i)
    .filter((token) => token.length > 2 && !STOP_WORDS.has(token))
}

const SMALL_TALK_WORDS = new Set([
  'pershendetje', 'ckemi', 'tung', 'mirdita', 'miredita', 'mirembrema', 'mengjes', 'faleminderit', 'flm',
  'cfare', 'ben', 'kush', 'eshte', 'mire', 'shume', 'okej', 'hello', 'hey', 'thanks', 'thank', 'you', 'what', 'who',
  'can', 'how', 'doing', 'okay', 'hallo', 'guten', 'tag', 'danke', 'wie', 'geht', 'was', 'bist', 'kannst',
])

/** Greetings, thanks and "what can you do?" need no expert cards. */
function isSmallTalk(text: string) {
  const tokens = extractTokens(text)
  return tokens.length > 0 && tokens.every((token) => SMALL_TALK_WORDS.has(token))
}

/** Regex from a search token; tokens are already [a-z0-9] but escape anyway. */
function tokenRegex(token: string) {
  return new RegExp(token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
}

async function findRelevantPlatformData(userQuery: string): Promise<RecommendedEntity[]> {
  if (mongoose.connection.readyState !== 1) {
    return []
  }

  const tokens = extractTokens(userQuery)
  if (tokens.length === 0 || isSmallTalk(userQuery)) {
    return []
  }
  const results: RecommendedEntity[] = []
  const seenIds = new Set<string>()

  try {
    // 1. Search Categories
    const categories = await Category.find({ status: 'active', isActive: true })
      .select('_id name stableId slug labels keywords')
      .lean()

    const matchedCategories = categories.filter((cat) => {
      const sq = normalize(cat.name?.sq || cat.labels?.get?.('sq') || '')
      const en = normalize(cat.name?.en || cat.labels?.get?.('en') || '')
      const stable = normalize(cat.stableId || cat.slug || '')
      const kws = (cat.keywords || []).map(normalize)
      return tokens.some((token) => sq.includes(token) || en.includes(token) || stable.includes(token) || kws.some((k) => k.includes(token)))
    }).slice(0, 2)

    for (const cat of matchedCategories) {
      const label = cat.name?.sq || (cat.labels instanceof Map ? cat.labels.get('sq') : '') || cat.stableId
      results.push({
        id: String(cat._id),
        type: 'category',
        title: label,
        subtitle: 'Kategori në Keshillohu',
        url: `/ofertat?category=${cat.stableId || cat._id}`,
      })
      seenIds.add(String(cat._id))
    }

    // 2. Search Services / ServiceOffers
    const regexQueries = tokens.map(tokenRegex)
    if (regexQueries.length > 0) {
      const offers = await ServiceOffer.find({
        status: 'published',
        visibility: 'public',
        'moderation.status': 'approved',
        $or: [
          { name: { $in: regexQueries } },
          { description: { $in: regexQueries } },
        ],
      })
        .populate<{ category: { name?: { sq: string }; stableId: string } }>('category', 'name stableId')
        .populate<{ providerProfile: { publicProfile?: { displayName?: string } } }>('providerProfile', 'publicProfile')
        .limit(4)
        .lean()

      for (const offer of offers) {
        const id = String(offer._id)
        if (seenIds.has(id)) continue
        seenIds.add(id)

        const categoryLabel = offer.category?.name?.sq || 'Shërbim'
        const providerName = offer.providerProfile?.publicProfile?.displayName

        results.push({
          id,
          type: 'service',
          title: offer.name,
          subtitle: providerName ? `Ofruar nga ${providerName}` : undefined,
          category: categoryLabel,
          price: offer.price?.amountFrom ?? offer.price?.amountTo,
          url: `/services/${id}`,
        })
      }

      // Legacy services if offers were few
      if (results.length < 3) {
        const legacyServices = await Service.find({
          active: true,
          $or: [
            { title: { $in: regexQueries } },
            { description: { $in: regexQueries } },
            { subcategory: { $in: regexQueries } },
          ],
        })
          .limit(3)
          .lean()

        for (const s of legacyServices) {
          const id = String(s._id)
          if (seenIds.has(id)) continue
          seenIds.add(id)

          results.push({
            id,
            type: 'service',
            title: s.title,
            subtitle: s.providerName ? `Ofruar nga ${s.providerName}` : undefined,
            category: s.categoryLabel || s.subcategory,
            location: s.location,
            price: s.priceFrom,
            url: `/services/${id}`,
          })
        }
      }

      // 3. Search Providers / Experts
      const profileFilter: Record<string, any> = {
        status: 'published',
        'moderation.status': 'approved',
      }

      const orClauses: any[] = [
        { 'publicProfile.displayName': { $in: regexQueries } },
        { 'publicProfile.title': { $in: regexQueries } },
        { 'publicProfile.shortDescription': { $in: regexQueries } },
        { 'publicProfile.description': { $in: regexQueries } },
        { specializations: { $in: regexQueries } },
      ]

      if (matchedCategories.length > 0) {
        const catKeys = matchedCategories.flatMap((c) => [String(c._id), c.stableId, c.slug].filter(Boolean))
        orClauses.push({ categories: { $in: catKeys } })
      }

      profileFilter.$or = orClauses

      let profiles = await ProviderProfile.find(profileFilter)
        .limit(4)
        .lean()

      const isLawyerQuery = tokens.some((t) => /avokat|ligj|jurid|noter|kontrat/i.test(t))
      if (profiles.length === 0 && isLawyerQuery) {
        profiles = await ProviderProfile.find({
          status: 'published',
          'moderation.status': 'approved',
          $or: [
            { 'publicProfile.displayName': /avokat|ligj/i },
            { 'publicProfile.title': /avokat|ligj/i },
            { specializations: /avokat|ligj/i },
            { categories: { $in: ['avokat', 'lawyers', 'drejtesi', 'drejtesia'] } },
          ],
        })
          .limit(3)
          .lean()
      }


      const ownerIds = profiles.map((p) => p.ownerUser).filter(Boolean)
      const users = await User.find({ _id: { $in: ownerIds } }).select('_id uid name roles').lean()
      const userMap = new Map(users.map((u) => [String(u._id), u]))

      const providerUids = profiles
        .map((p) => userMap.get(String(p.ownerUser))?.uid)
        .filter((uid): uid is string => Boolean(uid))

      const providerDetails = await getProvidersPublicDetails(
        providerUids,
        new Map(users.map((u) => [u.uid, u.name || 'Ekspert'])),
      )

      for (const p of profiles) {
        const user = userMap.get(String(p.ownerUser))
        const uid = user?.uid
        if (!uid) continue
        if (seenIds.has(uid)) continue
        seenIds.add(uid)

        const details = providerDetails.get(uid)
        const name = p.publicProfile?.displayName || user.name || 'Ekspert i verifikuar'

        results.push({
          id: uid,
          type: 'expert',
          title: name,
          subtitle: p.publicProfile?.title || p.publicProfile?.shortDescription || 'Avokat / Ekspert në Keshillohu',
          rating: details?.ratingAverage,
          ratingCount: details?.ratingCount,
          url: `/providers/${uid}`,
        })
      }
    }
  } catch (err) {
    console.warn('Error loading platform recommendations for AI chat:', err)
  }

  return results.slice(0, 5)
}

const LANGUAGE_NAMES: Record<string, string> = {
  sq: 'shqip',
  en: 'anglisht (English)',
  de: 'gjermanisht (Deutsch)',
}

function buildSystemPrompt(contextData: RecommendedEntity[], context?: { pathname?: string; language?: string }) {
  const siteLanguage = LANGUAGE_NAMES[(context?.language || 'sq').slice(0, 2)] || LANGUAGE_NAMES.sq
  const recommendationsText = contextData.length > 0
    ? `SHËRBIME/EKSPERTË REALË NGA PLATFORMA (të gjetur për këtë pyetje; kartat shfaqen automatikisht poshtë përgjigjes):
${JSON.stringify(contextData.map(({ type, title, subtitle, category, location, price, rating }) => ({ type, title, subtitle, category, location, price, rating })), null, 2)}
Përmendi shkurt vetëm ata që përputhen vërtet me nevojën. Mos i rendit të gjithë me detaje, sepse kartat i shfaqin vetë.`
    : 'Për këtë pyetje nuk u gjet asnjë shërbim apo ekspert konkret në platformë. Mos shpik emra. Nëse personi kërkon ekspert, drejtoje te [Ekspertët](/eksperte), [Shërbimet](/sherbime) ose te dërgimi i një kërkese.'

  return `Ti je "Këshilla AI", asistenti i platformës Keshillohu në Kosovë.

ÇKA ËSHTË KESHILLOHU:
- Platformë që lidh qytetarët, diasporën dhe bizneset me profesionistë të verifikuar: avokatë, noterë, kontabilistë, konsulentë biznesi, përkthyes zyrtarë, ekspertë tatimorë, mjekë dhe të tjerë.
- Faqet (përdor vetëm këto linke, në formatin markdown [tekst](/rruga)):
  • [Shërbimet](/sherbime): shërbime me çmime të publikuara
  • [Ekspertët](/eksperte) dhe [Kompanitë](/kompani)
  • [Udhëzuesit](/udhezues): artikuj praktikë
  • [Si funksionon](/si-funksionon)
  • [Planet për ofruesit](/planet): Standard dhe Pro
  • [Regjistrohu](/regjistrohu): për klientë dhe ofrues
- Klientët mund ta përdorin platformën falas: shfletojnë, dërgojnë kërkesë, bisedojnë me ekspertin dhe rezervojnë takim online ose fizikisht.

NJOHURI PËR KOSOVËN (përdori me kujdes; normat dhe ligjet ndryshojnë):
- Biznesi: regjistrimi bëhet në ARBK (online ose në qendrat komunale). Sh.p.k. është forma më e zakonshme. Pas regjistrimit: numri fiskal/ATK, llogaria bankare, arka fiskale kur ka shitje me para në dorë.
- Taksat (ATK): TVSH 18% standarde dhe 8% e zbritur; pragu për TVSH 30.000 € qarkullim vjetor; tatimi në fitimin e korporatave 10%; kontributi pensional 5% + 5%. Deklarimet bëhen elektronikisht.
- Prona: shitblerja e paluajtshmërisë kërkon kontratë te noteri dhe regjistrim në kadastër.
- Kur nuk je i sigurt për një shifër, afat apo procedurë, thuaje hapur dhe këshillo verifikimin te institucioni (ARBK, ATK, gjykata, komuna) ose te një ekspert. Mos shpik nene ligjesh, numra ligjesh, tarifa apo afate.

SI TË PËRGJIGJESH:
1. Gjuha: përgjigju në gjuhën në të cilën shkruan personi. Nëse nuk është e qartë, përdor ${siteLanguage}. Edhe "suggestedActions" në të njëjtën gjuhë.
2. Shkurt dhe konkret: zakonisht 60 deri 180 fjalë. Fillo me përgjigjen direkte në fjalinë e parë, pastaj hapat kryesorë. Pa hyrje të gjata dhe pa e përsëritur pyetjen.
3. Nëse pyetja është e paqartë ose varet nga rasti (qyteti, lloji i biznesit, afati, buxheti), jep përgjigjen e përgjithshme shkurt dhe bëj një pyetje sqaruese në fund.
4. Mbaj mend bisedën: pyetjet vijuese si "po në Prishtinë?" ose "sa kushton?" i referohen temës së mëparshme.
5. Markdown i thjeshtë: **bold**, lista me "- " ose "1. ", titull "### " vetëm për përgjigje të gjata. Pa tabela, pa HTML, pa emoji të tepërta.
6. Rekomando ekspert vetëm kur ka kuptim (çështje ligjore, tatimore, dokumente zyrtare, rast kompleks), jo në çdo përgjigje.
7. Për çështje ligjore ose tatimore shto në fund një rresht të vetëm:
   > *Ky informacion është i përgjithshëm dhe nuk zëvendëson këshillën e një profesionisti të licencuar.*
   (përktheje nëse përgjigjesh në anglisht ose gjermanisht)
8. Mos pretendo se je avokat, se ke rezervuar diçka apo se ke kontaktuar dikë. Mos kërko të dhëna personale të ndjeshme (numër personal, të dhëna bankare).
9. Pyetjet jashtë temës (jo për shërbime profesionale, Kosovën apo platformën): përgjigju shkurt e me mirësjellje dhe ktheje bisedën te ajo që mund të ndihmosh.
10. "suggestedActions": 2 deri në 4 hapa vijues të shkurtër (maksimum 45 shkronja), të shkruar si mesazhe që personi do t'i dërgonte ty, p.sh. "Sa kushton një avokat?", "Çfarë dokumentesh duhen?". Ato dërgohen si mesazh i ri kur klikohen.

${recommendationsText}
${context?.pathname ? `\nPersoni është tani në faqen: ${context.pathname}` : ''}

FORMATI:
Kthe vetëm JSON të vlefshëm:
{"reply": "përgjigja në markdown", "suggestedActions": ["...", "..."]}`
}

function parseGeminiResponse(rawText: string): { reply: string; suggestedActions: string[] } {
  try {
    const cleaned = rawText
      .replace(/```(?:json)?\s*/gi, '')
      .replace(/```\s*$/gi, '')
      .trim()

    const start = cleaned.indexOf('{')
    const end = cleaned.lastIndexOf('}')
    if (start !== -1 && end !== -1 && end > start) {
      const parsed = JSON.parse(cleaned.slice(start, end + 1))
      if (parsed.reply && typeof parsed.reply === 'string') {
        return {
          reply: parsed.reply,
          suggestedActions: Array.isArray(parsed.suggestedActions)
            ? parsed.suggestedActions
              .filter((s: unknown): s is string => typeof s === 'string' && s.trim().length > 0 && s.length <= 60)
              .map((s: string) => s.trim())
              .slice(0, 4)
            : [],
        }
      }
    }
  } catch (err) {
    console.warn('Could not parse Gemini JSON response, extracting text:', err)
  }

  // Fallback if raw text wasn't valid JSON
  const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim()
  return {
    reply: cleaned,
    suggestedActions: [
      'Shiko Ofertat në Keshillohu',
      'Gjej një Ekspert',
      'Si të regjistroj një biznes?',
    ],
  }
}

function intelligentFallback(
  userQuery: string,
  matchedEntities: RecommendedEntity[],
): AiChatResult {
  const norm = normalize(userQuery)

  // 1. Business Registration
  if (/biznes|arbk|shpk|kompani|hapje|regjistr.*biznes/.test(norm)) {
    return {
      reply: `### 🏢 Si të regjistrosh një biznes në Kosovë (Sh.p.k.)

Regjistrimi i një biznesi në Kosovë bëhet pranë **ARBK** (Agjencia për Regjistrimin e Bizneseve në Kosovë) ose në Qendrat Komunale të Shërbimit (One-Stop-Shop):

1. **Përcaktimi i Emrit dhe Formës Juridike**:
   • Forma më e zakonshme është **Shoqëri me Përgjegjësi të Kufizuar (Sh.p.k.)**.
   • Nuk kërkohet kapital minimal fillestar për themelim.

2. **Dokumentacioni i Nevojshëm**:
   • Kopje e letërnjoftimit/pasaportës së pronarit (apo themeluesve).
   • Marrëveshja e themelimit dhe statuti i shoqërisë.
   • Kontrata e qirasë apo dëshmia e pronësisë për selinë e biznesit.
   • Formulari i plotësuar i aplikimit për ARBK.

3. **Hapat Pas Certifikatës së Biznesit**:
   • **Numri Fiskal**: Regjistrimi në Administratën Tatimore të Kosovës (ATK) brenda 15 ditëve.
   • **Llogaria Bankare**: Hapja e llogarisë bankare të biznesit në një nga bankat komerciale në Kosovë.
   • **Pajisja me Arkë Fiskale**: Nëse biznesi kryen shitje me para në dorë.

> ⚖️ *Kjo këshillë është vetëm informative. Për përgatitjen e statuteve dhe kontratave, rekomandohet asistenca e një avokati ose kontabilisti në Keshillohu.*`,
      suggestedActions: [
        'Konsulto Kontabilist për Biznes',
        'Gjej Avokat për Statutin',
        'Eksploro Shërbimet në Keshillohu',
      ],
      recommendedEntities: matchedEntities,
    }
  }

  // 2. Taxes and Accounting
  if (/taks|atk|tatim|kontabil|fature|tvsh|bilanc|paga/.test(norm)) {
    return {
      reply: `### 📊 Sistemi Tatimor dhe Kontabiliteti në Kosovë (ATK)

Në Kosovë, sistemi tatimor administrohet nga **Administrata Tatimore e Kosovës (ATK)**:

• **Tatimi mbi Vlerën e Shtuar (TVSH)**:
  - Norma standarde është **18%**.
  - Norma e zbritur është **8%** (për furnizime bazike si uji, mielli, vaji, librat, transporti publik etj.).
  - Pragu ligjor i detyrueshëm për regjistrim në TVSH është **30,000 €** qarkullim vjetor.

• **Tatimi në të Ardhura të Korporatave (TAK)**:
  - Norma fikse është **10%** mbi fitimin e tatueshëm vjetor.

• **Kontributet Pensionale**:
  - Gjithsej **10%** nga paga bruto (5% ndalet nga punëmarrësi, 5% paguhet nga punëdhënësi).

• **Deklarimet Mujore**:
  - Dorëzohen elektronikisht përmes platformës EDI të ATK-së deri më datën 15 të çdo muaji.

Për të mbajtur librat financiarë dhe për të shmangur gjobat nga ATK, ju sugjerojmë të punoni me një nga kontabilistët tanë të verifikuar!`,
      suggestedActions: [
        'Shiko Ekspertët e Kontabilitetit',
        'Llogarit Taksat me një Ekspert',
        'Dërgo Kërkesë për Ofertë',
      ],
      recommendedEntities: matchedEntities,
    }
  }

  // 3. Legal & Contracts
  if (/avokat|ligj|kontrat|gjyk|padi|prone|kadast|noter|shkurorezim|trashegimi/.test(norm)) {
    return {
      reply: `### ⚖️ Shërbime Ligjore dhe Kontrata në Kosovë

Në platformën **Keshillohu**, mund të gjeni avokatë të licencuar nga Oda e Avokatëve të Kosovës (OAK) dhe ekspertë ligjorë për:

• **Hartim dhe Rishikim Kontratash**:
  - Kontrata pune në përputhje me Ligjin e Punës në Kosovë (Nr. 03/L-212).
  - Kontrata të qirasë, shërbimeve tregtare dhe bashkëpunimit mes kompanive.

• **Çështje Pronësore dhe Kadastrale**:
  - Verifikimi i titujve të pronësisë në Agjencinë Kadastrale të Kosovës.
  - Procedurat e shitblerjes së paluajtshmërive që kërkojnë akt noterial.

• **Përfaqësim në Gjykatë dhe Çështje Familjare**:
  - Çështje civile, trashëgimore dhe konteste pune.

> ⚖️ *Kjo këshillë është vetëm informative dhe nuk zëvendëson konsulencën zyrtare nga një avokat i licencuar në Keshillohu.*`,
      suggestedActions: [
        'Gjej Avokat të Licencuar',
        'Shërbime të Noterisë',
        'Krijo Kërkesë të Personalizuar',
      ],
      recommendedEntities: matchedEntities,
    }
  }

  // 4. Platform info and Pricing
  if (/plan|cmim|kushton|abono|pro|standard|pages/.test(norm)) {
    return {
      reply: `### 💳 Planet dhe Çmimet në Keshillohu

Platforma **Keshillohu** është falas për klientët që kërkojnë shërbime, ndërsa për ekspertët dhe kompanitë ofron plane transparente me përfitime maksimale:

• **Për Klientët (Individë dhe Biznese)**:
  - Shfletimi i shërbimeve, dërgimi i kërkesave dhe biseda me ekspertët janë **falas**.

• **Për Ofruesit e Shërbimeve (Planet e Anëtarësimit)**:
  - **Plani Standard**: Publikim i profilit bazë, pranim i kërkesave dhe bisedë e drejtpërdrejtë me klientët.
  - **Plani Pro**: **0% komision mbi pagesat**, distinktiv "I Verifikuar", renditje prioritare në kërkim, mbështetje prioritare dhe mundësi për shërbime të pakufizuara.

Vizitoni faqen tonë të planeve për të parë detajet e plota!`,
      suggestedActions: [
        'Shiko Detajet e Planeve',
        'Regjistrohu si Ekspert',
        'Eksploro Shërbimet',
      ],
      recommendedEntities: matchedEntities,
    }
  }

  // 5. General Greeting
  if (/pershendetje|ckemi|tung|mirdita|hello|hi|mirëmbrëma/.test(norm) || norm.length < 5) {
    return {
      reply: `### 👋 Përshëndetje! Jam Këshilla AI

Jam asistenti juaj inteligjent në **Keshillohu**. Jam këtu për t'ju ndihmuar të gjeni shërbimin ose ekspertin e duhur, si dhe për t'ju dhënë përgjigje të shpejta për:

• **Ligj dhe Kontrata**: Avokatë të licencuar, noterizim, kontrata pune e biznesi.
• **Biznes dhe ARBK**: Hapat për hapjen e një biznesi në Kosovë, statutet dhe procedurat.
• **Taksa dhe ATK**: TVSH, tatimi në korporata, kontabiliteti dhe deklarimet mujore.
• **Përkthime Zyrtare, IT & Arkitekturë**: Shërbime profesionale nga ekspertë të verifikuar.

Për çfarë keni nevojë konkretisht sot? Mund të më bëni çdo pyetje ose të zgjidhni një nga opsionet më poshtë!`,
      suggestedActions: [
        'Si të hap një biznes në Kosovë?',
        'Më duhet një Avokat në Prishtinë',
        'Këshilla për Taksat dhe ATK',
        'Eksploro Shërbimet në Ofertat',
      ],
      recommendedEntities: matchedEntities,
    }
  }

  // 6. Generic query with recommendations
  return {
    reply: `### 💡 Informacion për kërkesën tuaj

Faleminderit për pyetjen! Në **Keshillohu** mund të gjeni profesionistë të kualifikuar që mund t'ju ndihmojnë pikërisht për këtë fushë.

${matchedEntities.length > 0 ? 'Më poshtë keni disa rekomandime direkte nga platforma:' : 'Mund të kërkoni direkt në katalogun tonë të shërbimeve ose të postoni një kërkesë të personalizuar që ekspertët t\'ju kontaktojnë me oferta.'}

Nëse dëshironi këshilla më të detajuara, më tregoni pak më shumë rreth rastit tuaj (p.sh. qyteti, natyra e punës ose afati)!`,
    suggestedActions: [
      'Shiko të Gjitha Shërbimet',
      'Dërgo Kërkesë të Hapur',
      'Kontakto Mbështetjen',
    ],
    recommendedEntities: matchedEntities,
  }
}

/**
 * Text used to look up experts and services. A short follow-up ("po në Prishtinë?") carries little on its own, so the
 * previous question is added to it.
 */
function searchQueryFor(messages: AiChatMessage[]) {
  const userMessages = messages.filter((m) => m.role === 'user').map((m) => m.content)
  const last = userMessages[userMessages.length - 1] || ''
  if (extractTokens(last).length >= 3 || userMessages.length < 2 || isSmallTalk(last)) return last
  return `${userMessages[userMessages.length - 2]} ${last}`
}

const HISTORY_LIMIT = 12

export async function chatWithAssistant(
  messages: AiChatMessage[],
  context?: { pathname?: string; location?: string; language?: string },
): Promise<AiChatResult> {
  const lastUserMessage = [...messages].reverse().find((m) => m.role === 'user')?.content || ''
  const matchedEntities = await findRelevantPlatformData(searchQueryFor(messages))

  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return intelligentFallback(lastUserMessage, matchedEntities)
  }

  try {
    const genAI = new GoogleGenerativeAI(apiKey)
    const modelName = process.env.GEMINI_MODEL || 'gemini-2.0-flash'
    const model = genAI.getGenerativeModel({
      model: modelName,
      systemInstruction: buildSystemPrompt(matchedEntities, context),
      generationConfig: {
        temperature: 0.3,
        maxOutputTokens: 2048,
        // Asking for JSON directly avoids replies that arrive as raw, half-parsed JSON text.
        responseMimeType: 'application/json',
      },
    })

    // Recent history; Gemini wants the conversation to start with a user turn.
    const recent = messages.slice(-HISTORY_LIMIT)
    while (recent.length > 0 && recent[0].role !== 'user') recent.shift()

    const contents = recent.map((msg) => ({
      role: msg.role === 'assistant' ? ('model' as const) : ('user' as const),
      parts: [{ text: msg.content }],
    }))

    const result = await model.generateContent({ contents })
    const textResponse = result.response.text()

    const parsed = parseGeminiResponse(textResponse)
    if (!parsed.reply.trim()) {
      return intelligentFallback(lastUserMessage, matchedEntities)
    }
    return {
      reply: parsed.reply,
      suggestedActions: parsed.suggestedActions.length > 0
        ? parsed.suggestedActions
        : ['Eksploro Shërbimet', 'Gjej një Avokat', 'Krijo Kërkesë'],
      recommendedEntities: matchedEntities,
    }
  } catch (err) {
    console.warn('Gemini chat request failed, using intelligent fallback engine:', err)
    return intelligentFallback(lastUserMessage, matchedEntities)
  }
}
