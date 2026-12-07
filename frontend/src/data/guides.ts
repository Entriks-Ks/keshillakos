import type { Locale } from '../routes/routeMap'

export type GuideSection = {
  id: string
  tocLabel: string
  heading: string
  paragraphs: string[]
  steps?: Array<{ title: string; text: string }>
  table?: { headers: [string, string]; rows: Array<[string, string]> }
}

export type GuideFaq = { q: string; a: string }

export type GuideArticle = {
  slug: string
  categorySlug: string
  categoryLabel: Record<Locale, string>
  title: Record<Locale, string>
  dek: Record<Locale, string>
  shortAnswer: Record<Locale, string>
  authorName: string
  authorRole: Record<Locale, string>
  authorInitials: string
  lastChecked: string
  lastCheckedFormatted: Record<Locale, string>
  readMinutes: number
  sections: Record<Locale, GuideSection[]>
  faqs: Record<Locale, GuideFaq[]>
  sources: Record<Locale, string[]>
  relatedSlugs: string[]
}

export const GUIDES: GuideArticle[] = [
  {
    slug: 'firma-im-kosovo-gruenden',
    categorySlug: 'accounting-and-business',
    categoryLabel: {
      sq: 'Biznes & Themelim',
      en: 'Business formation',
      de: 'Gründung & Unternehmen',
    },
    title: {
      sq: 'Hapja e biznesit në Kosovë: hapat, dokumentet dhe forma ligjore',
      en: 'Starting a company in Kosovo: steps, documents and legal form',
      de: 'Firma im Kosovo gründen: Ablauf, Unterlagen und Rechtsform',
    },
    dek: {
      sq: 'Hap pas hapi drejt SH.P.K.-së ose biznesit individual – edhe kur jeton në diasporë.',
      en: 'Step by step to your SH.P.K. or sole proprietorship – even when living abroad.',
      de: 'Schritt für Schritt zur eigenen SH.P.K. oder Einzelfirma – auch wenn du im Ausland lebst.',
    },
    shortAnswer: {
      sq: 'Një kompani në Kosovë regjistrohet në Agjencinë e Regjistrimit të Bizneseve (ARBK) – personalisht ose përmes një personi me prokurë të vërtetuar. Për shumicën e themeluesve, SH.P.K. (Shoqëri me Përgjegjësi të Kufizuar) është forma më e përshtatshme sepse kufizon përgjegjësinë në kapitalin e firmës.',
      en: 'A company in Kosovo is registered with the Business Registration Agency (ARBK) – in person or through an authorised representative with a certified power of attorney. For most founders, an SH.P.K. (limited liability company) is the right legal form because liability stays with the company.',
      de: 'Eine Firma im Kosovo wird bei der Agentur für Unternehmensregistrierung (ARBK) angemeldet – persönlich oder über eine bevollmächtigte Person. Für die meisten Gründer ist die SH.P.K. (vergleichbar mit der GmbH) die passende Rechtsform, da nur das Firmenvermögen haftet.',
    },
    authorName: 'Keshillohu Redaksia',
    authorRole: {
      sq: 'Udhëzues i verifikuar me profesionistë të fushës',
      en: 'Reviewed with local tax & legal practitioners',
      de: 'Geprüft mit Fachleuten vor Ort',
    },
    authorInitials: 'KH',
    lastChecked: '2026-12-02',
    lastCheckedFormatted: {
      sq: '2 dhjetor 2026',
      en: '2 December 2026',
      de: '2. Dezember 2026',
    },
    readMinutes: 7,
    sections: {
      sq: [
        {
          id: 'forma',
          tocLabel: 'Cila formë ligjore?',
          heading: 'Cila formë ligjore të përshtatet?',
          paragraphs: [
            'Dy format më të shpeshta në Kosovë janë Biznesi Individual (B.I.) dhe Shoqëria me Përgjegjësi të Kufizuar (SH.P.K.). Te biznesi individual pronari përgjigjet me pasurinë personale, ndërsa te SH.P.K.-ja përgjegjësia kufizohet te pasuria e kompanisë.',
            'Nëse planifikon të punësosh staf, të marrësh kredi ose të lidhësh kontrata me partnerë dhe klientë të jashtëm, këshilltarët e biznesit zakonisht rekomandojnë SH.P.K.-në.',
          ],
        },
        {
          id: 'hapat',
          tocLabel: 'Hapat në 5 faza',
          heading: 'Si shkon procedura në 5 hapa',
          paragraphs: [],
          steps: [
            { title: 'Kontrollo emrin e biznesit', text: 'Verifiko në regjistrin publik të ARBK-së nëse emri i dëshiruar është i lirë.' },
            { title: 'Përgatit dokumentet themeluese', text: 'Statuti ose marrëveshja e themelimit, dokumentet e identifikimit dhe adresa e zyrës.' },
            { title: 'Dorëzo aplikimin në ARBK', text: 'Në qendrën komunale të ARBK-së, online në e-Kosova ose përmes një avokati/kontabilisti me prokurë.' },
            { title: 'Merr certifikatën dhe numrin fiskal', text: 'Pas miratimit merr Numrin Unik Identifikues (NUI), i cili shërben edhe për Administratën Tatimore (ATK).' },
            { title: 'Hap xhirollogarinë dhe cakto kontabilitetin', text: 'Hap llogarinë bankare të biznesit dhe regjistro kontabilistin ose deklarimet mujore në ATK.' },
          ],
        },
        {
          id: 'dokumentet',
          tocLabel: 'Dokumentet e nevojshme',
          heading: 'Çfarë dokumentesh të duhen?',
          paragraphs: [],
          table: {
            headers: ['Dokumenti', 'Shënim'],
            rows: [
              ['Formulari i aplikimit në ARBK', 'Plotësohet në qendrën e ARBK-së ose online'],
              ['Statuti / Marrëveshja e themelimit', 'Përcakton pronarët, aktivitetin dhe drejtorin'],
              ['Letërnjoftimi ose pasaporta', 'Për të gjithë themeluesit dhe drejtorin ekzekutiv'],
              ['Prokura e vërtetuar', 'Vetëm nëse dikush tjetër regjistron në emrin tënd (p.sh. nga diaspora)'],
              ['Adresa e biznesit', 'Kontratë qiraje ose dëshmi pronësie'],
            ],
          },
        },
        {
          id: 'kostot',
          tocLabel: 'Kostot dhe afatet',
          heading: 'Sa kushton dhe sa zgjat regjistrimi?',
          paragraphs: [
            'Regjistrimi fillestar në ARBK zakonisht përfundon brenda disa ditësh pune kur dokumentet janë të plota. Tarifa administrative zyrtare e regjistrimit në ARBK është simbolike ose pa pagesë për regjistrimin fillestar, ndërsa shpenzimet reale vijnë nga vërtetimet noteriale, prokurat nga jashtë dhe honorari i këshilltarit.',
            'Në Keshillohu sheh paraprakisht tarifat e konsultës dhe paketave të kontabilistëve dhe avokatëve para se të rezervosh.',
          ],
        },
      ],
      en: [
        {
          id: 'legal-form',
          tocLabel: 'Which legal form?',
          heading: 'Which legal form fits your business?',
          paragraphs: [
            'The two most common forms in Kosovo are the Sole Proprietorship (Biznes Individual) and the Limited Liability Company (SH.P.K.). With a sole proprietorship, you are personally liable. With an SH.P.K., liability is limited to company assets.',
            'If you plan to hire staff, sign larger client contracts or work with international partners, advisors usually recommend an SH.P.K.',
          ],
        },
        {
          id: 'steps',
          tocLabel: '5 steps',
          heading: 'The registration process in 5 steps',
          paragraphs: [],
          steps: [
            { title: 'Check the company name', text: 'Search the public ARBK register to confirm your chosen name is available.' },
            { title: 'Prepare founding documents', text: 'Draft the founding charter/statute, prepare ID copies and confirm the business address.' },
            { title: 'Submit the application to ARBK', text: 'At a municipal ARBK office, via e-Kosova, or through a local representative with a power of attorney.' },
            { title: 'Receive registration & fiscal number', text: 'You receive a Unique Identification Number (NUI) used across ARBK and the Tax Administration (ATK).' },
            { title: 'Open bank account & set up accounting', text: 'Open a corporate bank account and arrange monthly tax/VAT reporting with an accountant.' },
          ],
        },
        {
          id: 'documents',
          tocLabel: 'Required documents',
          heading: 'Which documents do you need?',
          paragraphs: [],
          table: {
            headers: ['Document', 'Note'],
            rows: [
              ['ARBK application form', 'Available at ARBK offices or online'],
              ['Charter / Statute', 'Defines shareholders, business activities and managing director'],
              ['ID card or passport', 'For all shareholders and the managing director'],
              ['Certified power of attorney', 'Required if someone registers on your behalf from abroad'],
              ['Business address proof', 'Lease agreement or property title'],
            ],
          },
        },
        {
          id: 'costs',
          tocLabel: 'Costs & timelines',
          heading: 'What does formation cost and how long does it take?',
          paragraphs: [
            'Initial registration at ARBK typically completes within a few business days once documents are complete. Administrative fees at ARBK are minimal, while main costs come from notary certifications, international powers of attorney and advisor fees.',
            'On Keshillohu, verified accountants and lawyers show their consultation and setup fees before you send a request.',
          ],
        },
      ],
      de: [
        {
          id: 'rechtsform',
          tocLabel: 'Welche Rechtsform?',
          heading: 'Welche Rechtsform passt zu dir?',
          paragraphs: [
            'Die beiden häufigsten Formen sind das Einzelunternehmen (Biznes Individual) und die SH.P.K. (Shoqëri me Përgjegjësi të Kufizuar). Beim Einzelunternehmen haftest du mit deinem Privatvermögen. Bei der SH.P.K. haftet nur das Firmenvermögen.',
            'Deshalb wählen die meisten Gründer, die Mitarbeiter einstellen oder Verträge mit Geschäftskunden schließen, die SH.P.K.',
          ],
        },
        {
          id: 'ablauf',
          tocLabel: 'Ablauf in 5 Schritten',
          heading: 'Der Ablauf in 5 Schritten',
          paragraphs: [],
          steps: [
            { title: 'Firmennamen prüfen', text: 'Prüfe im Register der ARBK, ob der gewünschte Name noch frei ist.' },
            { title: 'Unterlagen vorbereiten', text: 'Gesellschaftsvertrag bzw. Statut, Ausweise der Gesellschafter und Angaben zur Geschäftsadresse.' },
            { title: 'Antrag bei der ARBK stellen', text: 'Im Gemeindezentrum für Unternehmensregistrierung oder über eine bevollmächtigte Person, wenn du im Ausland lebst.' },
            { title: 'Registrierungsbescheinigung erhalten', text: 'Du bekommst die eindeutige Unternehmensnummer (NUI), die auch für die Steuerbehörde (ATK) gilt.' },
            { title: 'Bankkonto und Buchhaltung einrichten', text: 'Firmenkonto eröffnen, Buchhaltung und – falls nötig – Mehrwertsteuer anmelden.' },
          ],
        },
        {
          id: 'unterlagen',
          tocLabel: 'Unterlagen',
          heading: 'Welche Unterlagen brauchst du?',
          paragraphs: [],
          table: {
            headers: ['Unterlage', 'Hinweis'],
            rows: [
              ['Antragsformular', 'Bei der ARBK erhältlich oder online'],
              ['Gesellschaftsvertrag / Statut', 'Regelt Gesellschafter, Tätigkeit und Geschäftsführung'],
              ['Ausweis oder Pass', 'Von allen Gesellschaftern und der Geschäftsführung'],
              ['Vollmacht', 'Nur wenn jemand aus dem Ausland für dich anmeldet – beglaubigt'],
              ['Geschäftsadresse', 'Mietvertrag oder Eigentumsnachweis'],
            ],
          },
        },
        {
          id: 'kosten',
          tocLabel: 'Kosten & Dauer',
          heading: 'Was kostet die Gründung und wie lange dauert sie?',
          paragraphs: [
            'Bei vollständigen Unterlagen dauert die Eintragung bei der ARBK meist nur wenige Werktage. Die staatliche Registrierungsgebühr ist gering; wesentliche Kosten entstehen durch Notarbeglaubigungen, Vollmachten aus der Diaspora sowie das Honorar des Beraters.',
            'Auf Keshillohu siehst du die Honorare geprüfter Steuerberater und Anwälte vorab, bevor du einen Termin anfragst.',
          ],
        },
      ],
    },
    faqs: {
      sq: [
        { q: 'A mund ta hap kompaninë pa udhëtuar në Kosovë?', a: 'Po. Me një prokurë të vërtetuar (me apostille ose në konsullatë), një avokat ose i autorizuar mund ta kryejë regjistrimin në emrin tënd.' },
        { q: 'A kërkohet kapital minimal për SH.P.K.?', a: 'Sipas ligjit për shoqëritë tregtare, në Kosovë nuk kërkohet kapital i lartë minimal për të nisur një SH.P.K.; kontabilisti yt të konfirmon detajet për fushën specifike.' },
        { q: 'Kur duhet të regjistrohem për TVSH?', a: 'Regjistrimi për TVSH varet nga qarkullimi vjetor dhe aktiviteti; një këshilltar tatimor ta sqaron këtë që në takimin e parë.' },
      ],
      en: [
        { q: 'Can I start a company without travelling to Kosovo?', a: 'Yes. With a certified power of attorney (apostilled or done via a consulate), a local lawyer or authorised representative can complete registration on your behalf.' },
        { q: 'Do I need a large minimum share capital for an SH.P.K.?', a: 'Kosovo corporate law does not require a high minimum share capital to open a standard SH.P.K.; your accountant confirms any sector-specific rules.' },
        { q: 'When do I need to register for VAT?', a: 'VAT registration depends on your annual turnover threshold and business activity. A tax advisor can confirm whether voluntary or mandatory registration applies.' },
      ],
      de: [
        { q: 'Kann ich die Firma gründen, ohne in den Kosovo zu reisen?', a: 'Ja. Mit einer beglaubigten Vollmacht (Apostille oder Konsulat) kann eine bevollmächtigte Person im Kosovo die Anmeldung übernehmen.' },
        { q: 'Brauche ich ein hohes Mindestkapital für eine SH.P.K.?', a: 'Für eine reguläre SH.P.K. schreibt das kosovarische Recht kein hohes Stammkapital vor; Details für besondere Branchen klärt dein Berater.' },
        { q: 'Muss ich mich sofort für die Mehrwertsteuer registrieren?', a: 'Das hängt von deinem erwarteten Umsatz und der Branche ab. Ein Steuerberater klärt das im Erstgespräch.' },
      ],
    },
    sources: {
      sq: [
        'Agjencia e Regjistrimit të Bizneseve të Kosovës (ARBK) – arbk.rks-gov.net',
        'Administrata Tatimore e Kosovës (ATK) – atk-ks.org',
      ],
      en: [
        'Kosovo Business Registration Agency (ARBK) – arbk.rks-gov.net',
        'Tax Administration of Kosovo (ATK) – atk-ks.org',
      ],
      de: [
        'Agentur für Unternehmensregistrierung des Kosovo (ARBK) – arbk.rks-gov.net',
        'Steuerverwaltung des Kosovo (ATK/TAK) – atk-ks.org',
      ],
    },
    relatedSlugs: ['steuern-vermietung-kosovo-diaspora', 'vollmacht-notar-kosovo-ausland'],
  },
  {
    slug: 'steuern-vermietung-kosovo-diaspora',
    categorySlug: 'accounting-and-business',
    categoryLabel: {
      sq: 'Tatime & Kontabilitet',
      en: 'Tax & accounting',
      de: 'Steuern & Buchhaltung',
    },
    title: {
      sq: 'Të ardhurat nga qiraja dhe tatimet në Kosovë kur jeton jashtë',
      en: 'Taxes & rental income in Kosovo when living abroad',
      de: 'Mieteinnahmen & Steuern im Kosovo, wenn du im Ausland lebst',
    },
    dek: {
      sq: 'Çfarë duhet të deklarosh në ATK dhe si koordinohen tatimet me vendin ku jeton.',
      en: 'What needs to be declared with ATK and how cross-border tax rules work.',
      de: 'Was bei der ATK gemeldet werden muss und wie die Abstimmung mit dem Wohnsitzstaat läuft.',
    },
    shortAnswer: {
      sq: 'Nëse ke të ardhura nga qiraja ose pasuria në Kosovë, ato tatohen në Kosovë pranë Administratës Tatimore (ATK) pavarësisht se jeton në Gjermani, Zvicër apo Austri. Marrëveshjet për shmangien e tatimit të dyfishtë përcaktojnë si kreditohet tatimi në vendin ku banon.',
      en: 'Rental or property income earned in Kosovo is taxable in Kosovo with the Tax Administration (ATK), even if you live in Germany, Switzerland or Austria. Double-taxation agreements determine how Kosovo tax is credited in your country of residence.',
      de: 'Mieteinnahmen oder Einkünfte aus Immobilien im Kosovo sind grundsätzlich im Kosovo bei der Steuerverwaltung (ATK) steuerpflichtig – auch wenn du im Ausland wohnst. Doppelbesteuerungsabkommen regeln die Anrechnung im Wohnsitzstaat.',
    },
    authorName: 'Keshillohu Redaksia',
    authorRole: {
      sq: 'Udhëzues i verifikuar me profesionistë të fushës',
      en: 'Reviewed with tax practitioners',
      de: 'Geprüft mit Steuerfachleuten',
    },
    authorInitials: 'KH',
    lastChecked: '2026-12-01',
    lastCheckedFormatted: {
      sq: '1 dhjetor 2026',
      en: '1 December 2026',
      de: '1. Dezember 2026',
    },
    readMinutes: 5,
    sections: {
      sq: [
        {
          id: 'kush-deklaron',
          tocLabel: 'Kush deklaron?',
          heading: 'Kur lind detyrimi për deklarim në Kosovë?',
          paragraphs: [
            'Çdo pronar që jep me qira banesë, lokal ose tokë në Kosovë duhet të sigurohet që kontrata dhe qiraja e mbledhur deklarohen rregullisht në ATK.',
            'Kur qiramarrësi është biznes, shpesh biznesi mban tatimin në burim; kur qiramarrësi është person privat, deklarimin e bën vetë qiradhënësi ose kontabilisti i autorizuar.',
          ],
        },
        {
          id: 'dokumentet',
          tocLabel: 'Dokumentet',
          heading: 'Çfarë dokumentesh i duhen këshilltarit tatimor?',
          paragraphs: [],
          table: {
            headers: ['Dokumenti', 'Përdorimi'],
            rows: [
              ['Kontrata e qirasë', 'Vërteton shumën mujore dhe afatin e qirasë'],
              ['Faturat ose dëshmitë bankare', 'Dokumentojnë pagesat e pranuara'],
              ['Vërtetimi i tatimit të paguar në Kosovë', 'Shërben për deklaratën tatimore në Gjermani/Zvicër/Austri'],
            ],
          },
        },
      ],
      en: [
        {
          id: 'who-files',
          tocLabel: 'Who declares?',
          heading: 'When do you need to declare in Kosovo?',
          paragraphs: [
            'Anyone renting out an apartment, commercial unit or land in Kosovo must ensure rental income is reported to ATK.',
            'When the tenant is a registered company, withholding rules often apply; when renting to a private individual, the landlord or an appointed accountant files directly.',
          ],
        },
        {
          id: 'documents',
          tocLabel: 'Documents',
          heading: 'Which documents should you bring to a tax advisor?',
          paragraphs: [],
          table: {
            headers: ['Document', 'Purpose'],
            rows: [
              ['Lease agreement', 'Confirms monthly rent and contract dates'],
              ['Bank statements / receipts', 'Documents actual payments received'],
              ['ATK tax payment confirmation', 'Needed for your tax return in your country of residence'],
            ],
          },
        },
      ],
      de: [
        {
          id: 'wer-meldet',
          tocLabel: 'Wer meldet?',
          heading: 'Wann musst du Einkünfte im Kosovo melden?',
          paragraphs: [
            'Wer eine Wohnung, ein Geschäftslokal oder ein Grundstück im Kosovo vermietet, muss die Einnahmen gegenüber der ATK korrekt erklären.',
            'Ist der Mieter ein Unternehmen, führt oft dieses eine Quellensteuer ab. Bei privaten Mietern erklärt der Vermieter – meist über einen Steuerberater vor Ort.',
          ],
        },
        {
          id: 'unterlagen',
          tocLabel: 'Unterlagen',
          heading: 'Welche Unterlagen braucht dein Steuerberater?',
          paragraphs: [],
          table: {
            headers: ['Unterlage', 'Wofür'],
            rows: [
              ['Mietvertrag', 'Belegt Miethöhe und Laufzeit'],
              ['Kontoauszüge / Belege', 'Nachweis der tatsächlichen Mieteingänge'],
              ['Steuerbescheinigung der ATK', 'Wichtig für die Erklärung am Wohnsitz (DE / CH / AT)'],
            ],
          },
        },
      ],
    },
    faqs: {
      sq: [
        { q: 'A paguaj tatim dy herë nëse jetoj në Gjermani?', a: 'Mes Kosovës dhe vendeve si Gjermania ekzistojnë rregulla për shmangien e tatimit të dyfishtë; këshilltari yt siguron vërtetimet e nevojshme nga ATK.' },
        { q: 'A mund të autorizoj një kontabilist nga jashtë?', a: 'Po. Kontabilistët në Keshillohu këshillojnë rregullisht klientë nga diaspora me video dhe menaxhojnë deklarimet elektronike.' },
      ],
      en: [
        { q: 'Will I pay tax twice if I live in Germany or Switzerland?', a: 'Double-taxation rules prevent paying the same tax twice; your Kosovo advisor prepares the ATK confirmation your local accountant needs.' },
        { q: 'Can an accountant handle everything remotely?', a: 'Yes. Many accountants on Keshillohu advise diaspora clients via video and manage electronic ATK filings.' },
      ],
      de: [
        { q: 'Zahle ich doppelt Steuern, wenn ich in Deutschland wohne?', a: 'Doppelbesteuerungsabkommen verhindern eine doppelte Belastung. Dein Berater besorgt die passenden Nachweise für dein Finanzamt.' },
        { q: 'Kann ein Steuerberater das komplett online erledigen?', a: 'Ja. Viele Berater auf Keshillohu betreuen Mandanten aus der Diaspora per Video und reichen Meldungen elektronisch ein.' },
      ],
    },
    sources: {
      sq: ['Administrata Tatimore e Kosovës (ATK) – atk-ks.org'],
      en: ['Tax Administration of Kosovo (ATK) – atk-ks.org'],
      de: ['Steuerverwaltung des Kosovo (ATK) – atk-ks.org'],
    },
    relatedSlugs: ['firma-im-kosovo-gruenden', 'vollmacht-notar-kosovo-ausland'],
  },
  {
    slug: 'vollmacht-notar-kosovo-ausland',
    categorySlug: 'legal-services',
    categoryLabel: {
      sq: 'Noter & Drejtësi',
      en: 'Notaries & law',
      de: 'Notare & Recht',
    },
    title: {
      sq: 'Prokura dhe vërtetimi i dokumenteve për Kosovë nga jashtë',
      en: 'Powers of attorney & notarising documents for Kosovo from abroad',
      de: 'Vollmacht & Beglaubigung für den Kosovo aus dem Ausland',
    },
    dek: {
      sq: 'Si të autorizosh dikë për blerje prone, trashëgimi ose biznes pa udhëtuar.',
      en: 'How to authorise someone for property, inheritance or business without travelling.',
      de: 'So bevollmächtigst du jemanden für Immobilien, Erbschaft oder Firma ohne Reise.',
    },
    shortAnswer: {
      sq: 'Kur nuk mund të jesh fizikisht në Kosovë, mund të lëshosh prokurë pranë konsullatës së Kosovës ose pranë një noteri lokal jashtë vendit të pajisur me vulën Apostille (dhe përkthim të vërtetuar në shqip).',
      en: 'When you cannot travel to Kosovo in person, you can issue a power of attorney at a Kosovo consulate or before a local notary abroad with an Apostille stamp and certified Albanian translation.',
      de: 'Wenn du nicht persönlich in den Kosovo reisen kannst, kannst du eine Vollmacht beim kosovarischen Konsulat oder bei einem Notar vor Ort mit Apostille und beglaubigter Übersetzung ausstellen.',
    },
    authorName: 'Keshillohu Redaksia',
    authorRole: {
      sq: 'Udhëzues i verifikuar me profesionistë të fushës',
      en: 'Reviewed with legal & notary advisors',
      de: 'Geprüft mit Rechts- & Notarfachleuten',
    },
    authorInitials: 'KH',
    lastChecked: '2026-11-28',
    lastCheckedFormatted: {
      sq: '28 nëntor 2026',
      en: '28 November 2026',
      de: '28. November 2026',
    },
    readMinutes: 4,
    sections: {
      sq: [
        {
          id: 'dy-rruget',
          tocLabel: 'Dy mënyrat kryesore',
          heading: 'Konsullata apo noter lokal me Apostille?',
          paragraphs: [
            'Mënyra më e drejtpërdrejtë është në konsullatën ose ambasadën e Republikës së Kosovës, ku dokumenti hartohet direkt në gjuhën shqipe.',
            'Nëse konsullata nuk ka termine të afërta, një noter në vendin ku jeton mund ta vërtetojë prokurën, e cila më pas pajiset me Apostille dhe përkthehet nga një përkthyes gjyqësor në Kosovë.',
          ],
        },
        {
          id: 'hapat',
          tocLabel: 'Hapat praktikë',
          heading: 'Çfarë duhet të bësh para se të shkosh te noteri',
          paragraphs: [],
          steps: [
            { title: 'Kërko tekstin e saktë nga avokati ose noteri në Kosovë', text: 'Shmang formulimet e përgjithshme; teksti duhet të përmendë numrin e parcelës, llogarisë apo çështjes.' },
            { title: 'Kontrollo të dhënat personale', text: 'Emri, numri personal i Kosovës ose pasaporta duhet të përputhen me dokumentet kadastrale.' },
            { title: 'Vërtetimi dhe Apostille', text: 'Vërteto nënshkrimin në konsullatë ose te noteri lokal + Apostille.' },
          ],
        },
      ],
      en: [
        {
          id: 'two-options',
          tocLabel: 'Two main options',
          heading: 'Kosovo consulate or local notary with Apostille?',
          paragraphs: [
            'The simplest route is often a Kosovo consulate or embassy, where the power of attorney can be signed directly in Albanian.',
            'If consulate slots are far out, a local notary in Germany, Switzerland or Austria can certify your signature, followed by an Apostille and certified Albanian translation.',
          ],
        },
        {
          id: 'steps',
          tocLabel: 'Practical steps',
          heading: 'What to prepare before your notary visit',
          paragraphs: [],
          steps: [
            { title: 'Request the exact draft from your Kosovo lawyer or notary', text: 'Avoid generic wording; property parcel numbers, company details or court references must match.' },
            { title: 'Verify personal identifiers', text: 'Check that your Kosovo personal ID number or passport details match existing records.' },
            { title: 'Certify & apostille', text: 'Sign before the consulate or local notary, then add the Apostille if signed abroad.' },
          ],
        },
      ],
      de: [
        {
          id: 'zwei-wege',
          tocLabel: 'Zwei Wege',
          heading: 'Kosovarisches Konsulat oder Notar vor Ort mit Apostille?',
          paragraphs: [
            'Am direktesten ist oft das kosovarische Konsulat, da das Dokument dort direkt auf Albanisch erstellt wird.',
            'Wenn kein zeitnaher Konsulatstermin frei ist, beglaubigt ein Notar an deinem Wohnort die Unterschrift; anschließend folgen Apostille und beglaubigte Übersetzung ins Albanische.',
          ],
        },
        {
          id: 'schritte',
          tocLabel: 'Vorbereitung',
          heading: 'Was du vor dem Notartermin klären solltest',
          paragraphs: [],
          steps: [
            { title: 'Entwurf vom Anwalt oder Notar im Kosovo anfordern', text: 'Keine Standardfloskeln: Grundstücksnummern, Firmendaten oder Aktenzeichen müssen exakt stimmen.' },
            { title: 'Ausweisdaten abgleichen', text: 'Name und kosovarische Personennummer bzw. Passdaten müssen zu den Registern passen.' },
            { title: 'Beglaubigung & Apostille', text: 'Unterschrift beim Konsulat oder Notar leisten und bei Bedarf mit Apostille versehen lassen.' },
          ],
        },
      ],
    },
    faqs: {
      sq: [
        { q: 'Sa kohë vlen një prokurë?', a: 'Vlefshmëria përcaktohet në vetë tekstin e prokurës — mund të jetë për një veprim të caktuar ose me afat të kufizuar kohor.' },
      ],
      en: [
        { q: 'How long is a power of attorney valid?', a: 'Validity depends on the wording in the document — it can be restricted to a single transaction or a defined time period.' },
      ],
      de: [
        { q: 'Wie lange ist eine Vollmacht gültig?', a: 'Das legt der Text selbst fest – meist wird sie auf einen bestimmten Vorgang oder einen festen Zeitraum begrenzt.' },
      ],
    },
    sources: {
      sq: ['Oda e Noterëve e Kosovës – noteria-ks.org'],
      en: ['Chamber of Notaries of Kosovo – noteria-ks.org'],
      de: ['Notarkammer des Kosovo – noteria-ks.org'],
    },
    relatedSlugs: ['firma-im-kosovo-gruenden', 'steuern-vermietung-kosovo-diaspora'],
  },
]

export function findGuideBySlug(slug: string | undefined): GuideArticle | undefined {
  if (!slug) return undefined
  return GUIDES.find((g) => g.slug === slug)
}
