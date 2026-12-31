"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sentinel = require("../src/core/sentinel-core.js");

test("toApa7SentenceCase converts Title Case while preserving acronyms, colons, em-dashes, and proper nouns", () => {
  const r = sentinel.toApa7SentenceCase(
    "NFT Authenticity in the Metaverse: An fMRI Study of Kantian Aesthetics and AI Art."
  );
  assert.equal(r.changed, true);
  assert.equal(
    r.proposed,
    "NFT authenticity in the Metaverse: An fMRI study of Kantian aesthetics and AI art"
  );
  assert.ok(r.issues.includes("trailing-period"));
  assert.ok(r.issues.includes("title-case"));

  const allCaps = sentinel.toApa7SentenceCase("BLOCKCHAIN PROVENANCE IN CONTEMPORARY ART: PART II");
  assert.equal(allCaps.changed, true);
  assert.equal(allCaps.issues.includes("all-caps"), true);
  assert.match(allCaps.proposed, /^Blockchain provenance/);

  const alreadyOk = sentinel.toApa7SentenceCase("Art and authenticity: Behavioral and eye-movement analyses");
  assert.equal(alreadyOk.changed, false);
  assert.deepEqual(alreadyOk.issues, []);

  const custom = sentinel.toApa7SentenceCase("Exploring Sketchnoting with MyBrandTool in Education", {
    extraProperNouns: ["MyBrandTool"],
  });
  assert.equal(custom.proposed, "Exploring sketchnoting with MyBrandTool in education");

  const emDash = sentinel.toApa7SentenceCase("Digital Objects — Reassessing Authenticity in Web3");
  assert.equal(emDash.proposed, "Digital objects — Reassessing authenticity in Web3");

  const pronounAndSpacedQ = sentinel.toApa7SentenceCase("Can I Trust You ? Photo Elicitation Methods");
  assert.equal(pronounAndSpacedQ.proposed, "Can I trust you ? Photo elicitation methods");
});

test("lintApa7Title detects metadata gaps on scholarly item types", () => {
  const res = sentinel.lintApa7Title({
    id: "users/0:A1",
    key: "A1",
    itemType: "journalArticle",
    title: "Visual Perception of Digital Art",
    creators: "",
    year: "",
    doi: "",
    publicationTitle: "",
  });
  assert.equal(res.titleChanged, true);
  assert.ok(res.metadataGaps.includes("missing-year"));
  assert.ok(res.metadataGaps.includes("missing-creators"));
  assert.ok(res.metadataGaps.includes("missing-venue"));
  assert.equal(res.severity, "warn");
});

test("detectPreprintSource identifies arXiv, PsyArXiv, bioRxiv, SSRN and ignores regular CSHL papers", () => {
  const arx = sentinel.detectPreprintSource({
    id: "users/0:P1",
    key: "P1",
    itemType: "journalArticle",
    title: "Eye tracking in virtual galleries",
    doi: "10.48550/arXiv.2401.12345",
    url: "https://arxiv.org/abs/2401.12345",
  });
  assert.equal(arx.isPreprint, true);
  assert.equal(arx.server, "arXiv");
  assert.equal(arx.preprintId, "2401.12345");
  assert.match(arx.lookupUrl, /^https:\/\/api\.crossref\.org\/works\?query\.title=/);

  const psy = sentinel.detectPreprintSource({
    itemType: "preprint",
    title: "Authenticity judgments in online markets",
    doi: "10.31234/osf.io/abc12",
  });
  assert.equal(psy.isPreprint, true);
  assert.equal(psy.server, "PsyArXiv");

  const regularCshl = sentinel.detectPreprintSource({
    itemType: "journalArticle",
    title: "Standard genome study",
    doi: "10.1101/gr.123456.120",
    publicationTitle: "Genome Research",
  });
  assert.equal(regularCshl.isPreprint, false);
});

test("parsePublishedUpgradeCandidate matches Crossref and OpenAlex candidates and skips preprints", () => {
  const orig = {
    title: "Art and authenticity: Behavioral and eye-movement analyses",
    doi: "10.31234/osf.io/xyz99",
  };
  const crJson = {
    message: {
      items: [
        {
          type: "posted-content",
          DOI: "10.31234/osf.io/xyz99",
          title: ["Art and authenticity: Behavioral and eye-movement analyses"],
          "container-title": ["PsyArXiv"],
        },
        {
          type: "journal-article",
          DOI: "10.1037/aca0000026",
          title: ["Art and authenticity: Behavioral and eye-movement analyses"],
          "container-title": ["Psychology of Aesthetics, Creativity, and the Arts"],
          volume: "9",
          issue: "4",
          page: "391-405",
          publisher: "APA",
          issued: { "date-parts": [[2015]] },
        },
      ],
    },
  };
  const crMatch = sentinel.parsePublishedUpgradeCandidate(crJson, "crossref", orig);
  assert.ok(crMatch);
  assert.equal(crMatch.doi, "10.1037/aca0000026");
  assert.equal(crMatch.year, "2015");
  assert.ok(crMatch.similarity >= 0.99);

  const plan = sentinel.planPreprintUpgradeMerge(
    { itemType: "preprint", doi: "10.31234/osf.io/xyz99", publicationTitle: "PsyArXiv" },
    crMatch
  );
  assert.equal(plan.updates.itemType, "journalArticle");
  assert.equal(plan.updates.doi, "10.1037/aca0000026");
  assert.equal(plan.extraLine, "Preprint-DOI: 10.31234/osf.io/xyz99");
  assert.ok(plan.preserved.includes("annotations"));
  assert.ok(plan.preserved.includes("notes"));

  const oaJson = {
    results: [
      {
        type: "article",
        doi: "https://doi.org/10.1037/aca0000026",
        display_name: "Art and authenticity: Behavioral and eye-movement analyses",
        publication_year: 2015,
        biblio: { volume: "9", issue: "4", first_page: "391", last_page: "405" },
        primary_location: {
          source: {
            display_name: "Psychology of Aesthetics, Creativity, and the Arts",
            host_organization_name: "American Psychological Association",
          },
        },
      },
    ],
  };
  const oaMatch = sentinel.parsePublishedUpgradeCandidate(oaJson, "openalex", orig);
  assert.ok(oaMatch);
  assert.equal(oaMatch.pages, "391-405");
});

test("auditLibraryHygiene computes duplicates, missing PDFs, APA issues, preprints, and bounded score", () => {
  const items = [
    {
      id: "users/0:1", key: "1", libraryScope: "users/0", itemType: "journalArticle",
      title: "Authenticity In Digital Art Markets", creators: "Smith, J.", year: "2024",
      doi: "10.1000/dup1", publicationTitle: "Art Journal", hasPdf: true,
    },
    {
      id: "groups/1:2", key: "2", libraryScope: "groups/1", itemType: "journalArticle",
      title: "Authenticity in digital art markets", creators: "Smith, J.", year: "2024",
      doi: "https://doi.org/10.1000/DUP1", publicationTitle: "Art Journal", hasPdf: false,
    },
    {
      id: "users/0:3", key: "3", libraryScope: "users/0", itemType: "book",
      title: "Ways of seeing digital images", creators: "Berger, A.", year: "2022",
      doi: "", hasPdf: false,
    },
    {
      id: "users/0:4", key: "4", libraryScope: "users/0", itemType: "book",
      title: "Ways of Seeing Digital Images!", creators: "Berger, A.", year: "2022",
      doi: "", hasPdf: true,
    },
    {
      id: "users/0:5", key: "5", libraryScope: "users/0", itemType: "preprint",
      title: "Early preprint on gaze tracking", creators: "Lee, K.", year: "2026",
      doi: "10.48550/arXiv.2601.00001", hasPdf: true,
    },
  ];
  const rep = sentinel.auditLibraryHygiene(items);
  assert.equal(rep.summary.totalItems, 5);
  assert.equal(rep.duplicateDois.length, 1);
  assert.equal(rep.duplicateTitleYears.length, 1); // Berger pair (DOI dup pair skipped)
  assert.equal(rep.summary.preprintCount, 1);
  assert.equal(rep.summary.missingPdfCount, 2);
  assert.ok(rep.summary.apaCount >= 1);
  assert.ok(rep.summary.healthScore >= 0 && rep.summary.healthScore <= 100);

  const md = sentinel.formatHygieneReportMD(rep, { date: "2026-12-20" });
  assert.match(md, /# Library Sentinel Hygiene Report/);
  assert.match(md, /APA 7 Title Fixes/);
});

test("buildOpenAlexFrontierUrl and formatFrontierDigestMD produce valid Markdown checklist", () => {
  const url = sentinel.buildOpenAlexFrontierUrl("NFT authenticity", { fromDate: "2026-11-20", perPage: 10 });
  assert.match(url, /^https:\/\/api\.openalex\.org\/works\?filter=from_publication_date:2026-11-20/);
  assert.match(url, /search=NFT%20authenticity/);

  const md = sentinel.formatFrontierDigestMD(
    [
      {
        display_name: "Provenance cues in virtual exhibitions",
        publication_year: 2026,
        doi: "https://doi.org/10.1234/test2026",
        cited_by_count: 3,
        authorships: [{ author: { display_name: "A. Researcher" } }],
        primary_location: { source: { display_name: "Journal of Visual Culture" } },
        open_access: { oa_url: "https://example.org/paper.pdf" },
      },
    ],
    { query: "NFT authenticity", date: "2026-12-20" }
  );
  assert.match(md, /- \[ \] \*\*Provenance cues in virtual exhibitions\*\*/);
  assert.match(md, /\[OA PDF\]\(https:\/\/example\.org\/paper\.pdf\)/);
  assert.match(md, /\[DOI\]\(https:\/\/doi\.org\/10\.1234\/test2026\)/);
});

test("Citation Chaser helpers parse refs, build bare lookup URLs, normalize candidates, and plan imports", () => {
  assert.equal(sentinel.CORE_VERSION, "1.3.0");

  const parsedDoi = sentinel.parseSelectedReferenceText(
    "[14] Newman, G. E., & Bloom, P. (2012). Art and authen-\nticity: The importance of originals in judgments of value. doi:10.1037/a0026035."
  );
  assert.equal(parsedDoi.doi, "10.1037/a0026035");
  assert.equal(parsedDoi.year, "2012");
  assert.equal(parsedDoi.firstAuthor, "Newman");
  assert.match(parsedDoi.cleaned, /authenticity/);
  assert.equal(parsedDoi.hasIdentifier, true);

  const parsedArxiv = sentinel.parseSelectedReferenceText("12. Sato, K. (2025). Visual gaze in XR galleries. arXiv:2501.12345v2 PMID: 38123456 ISBN-13: 978-0-14-312774-1");
  assert.equal(parsedArxiv.arxivId, "2501.12345v2");
  assert.equal(parsedArxiv.pmid, "38123456");
  assert.equal(parsedArxiv.isbn, "9780143127741");

  const urls = sentinel.buildCitationChaserLookupUrls(parsedDoi, { mailto: "reader@example.org" });
  assert.equal(urls.crossrefUrl, "https://api.crossref.org/works/10.1037/a0026035?mailto=reader%40example.org");
  assert.equal(urls.openAlexUrl, "https://api.openalex.org/works/https://doi.org/10.1037/a0026035?mailto=reader%40example.org");
  assert.equal(urls.arxivUrl, "");

  const arxUrls = sentinel.buildCitationChaserLookupUrls(parsedArxiv);
  assert.equal(arxUrls.arxivUrl, "https://export.arxiv.org/api/query?id_list=2501.12345v2");

  const crCand = sentinel.parseCitationChaserCandidate({
    message: {
      type: "journal-article",
      title: ["Art and authenticity"],
      "container-title": ["Journal of Experimental Psychology: General"],
      volume: "141",
      issue: "3",
      page: "558-569",
      DOI: "10.1037/a0026035",
      issued: { "date-parts": [[2012]] },
      author: [{ given: "George E.", family: "Newman" }, { given: "Paul", family: "Bloom" }],
      link: [{ URL: "https://example.org/newman2012.pdf", "content-type": "application/pdf" }],
    },
  }, "crossref");
  assert.equal(crCand.itemType, "journalArticle");
  assert.equal(crCand.creators.length, 2);
  assert.equal(crCand.oaPdfUrl, "https://example.org/newman2012.pdf");

  const oaCand = sentinel.parseCitationChaserCandidate({
    display_name: "Art and authenticity",
    type: "article",
    doi: "https://doi.org/10.1037/a0026035",
    publication_year: 2012,
    biblio: { volume: "141", issue: "3", first_page: "558", last_page: "569" },
    authorships: [{ author: { display_name: "George E. Newman" } }],
    primary_location: { source: { display_name: "JEP: General" } },
    best_oa_location: { pdf_url: "https://oa.example.org/paper.pdf" },
  }, "openalex");
  assert.equal(oaCand.oaPdfUrl, "https://oa.example.org/paper.pdf");
  assert.equal(oaCand.pages, "558-569");

  assert.equal(
    sentinel.buildUnpaywallLookupUrl("10.1037/a0026035", "reader@example.org"),
    "https://api.unpaywall.org/v2/10.1037/a0026035?email=reader%40example.org"
  );
  assert.equal(sentinel.buildUnpaywallLookupUrl("10.1037/a0026035", ""), "");
  assert.equal(
    sentinel.extractUnpaywallPdfUrl({ best_oa_location: { url_for_pdf: "https://up.example.org/oa.pdf" } }),
    "https://up.example.org/oa.pdf"
  );

  const plan = sentinel.planZoteroImportItem(crCand, { citingItemUri: "http://zotero.org/users/1/items/AAA111", linkDcRelation: true });
  assert.equal(plan.itemType, "journalArticle");
  assert.equal(plan.fields.DOI, "10.1037/a0026035");
  assert.deepEqual(plan.dcRelationTargets, ["http://zotero.org/users/1/items/AAA111"]);
  assert.equal(plan.oaPdfUrl, "https://example.org/newman2012.pdf");
});

test("W2-FA-51: APA 7 sentence-case preserves Unicode accented initials, LaTeX math, dotted initialisms/degrees, and lowercase meta- compounds", () => {
  assert.equal(
    sentinel.toApa7SentenceCase("Über die Ästhetik: Ein Beitrag zur Phänomenologie").proposed,
    "Über die ästhetik: Ein beitrag zur phänomenologie"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("L'Étranger: Études sur l'Authenticité").proposed,
    "L'étranger: Études sur l'authenticité"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("An U.S.A. and U.K. Study of Ph.D. Programs").proposed,
    "An U.S.A. and U.K. study of Ph.D. programs"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("Comparing Ed.D. and M.D. Outcomes in the U.S.A.").proposed,
    "Comparing Ed.D. and M.D. outcomes in the U.S.A."
  );
  assert.equal(
    sentinel.toApa7SentenceCase("Quantum $E = mc^2$ and $\\text{LaTeX}$ Models").proposed,
    "Quantum $E = mc^2$ and $\\text{LaTeX}$ models"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("Display Math $$\\sum_{i=1}^N X_i$$ in Qualitative Coding").proposed,
    "Display math $$\\sum_{i=1}^N X_i$$ in qualitative coding"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("A Meta-Analysis of Social Media").proposed,
    "A meta-analysis of social media"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("A Meta-Ethnography and Meta-Synthesis of Meta-Cognitive Meta-Theory").proposed,
    "A meta-ethnography and meta-synthesis of meta-cognitive meta-theory"
  );
  // Standalone Meta brand remains capitalized
  assert.equal(
    sentinel.toApa7SentenceCase("Privacy Governance at Meta Platforms").proposed,
    "Privacy governance at Meta platforms"
  );
  // Accented ALL-CAPS detection
  const accentedCaps = sentinel.toApa7SentenceCase("ÜBER DIE ÄSTHETIK: EIN BEITRAG");
  assert.ok(accentedCaps.issues.includes("all-caps"));
  assert.equal(accentedCaps.proposed, "Über die ästhetik: Ein beitrag");
});

test("Living Frontier v1.2 helpers reconstruct abstracts, filter/deduplicate OpenAlex noise, match library items, and seed queries", () => {
  const abs = sentinel.reconstructOpenAlexAbstract({
    "Abstract:": [0],
    Perceived: [1],
    authenticity: [2, 7],
    shapes: [3],
    collector: [4],
    valuation: [5],
    and: [6],
    judgments: [8],
  });
  assert.equal(abs, "Perceived authenticity shapes collector valuation and authenticity judgments");

  const filteredUrl = sentinel.buildOpenAlexFrontierUrl("NFT authenticity", {
    days: 90,
    peerReviewedOnly: true,
    oaOnly: true,
    citesWorkId: "https://openalex.org/W2123456789",
    sort: "cited",
    perPage: 25,
  });
  assert.match(filteredUrl, /primary_location\.source\.type:journal/);
  assert.match(filteredUrl, /is_oa:true/);
  assert.match(filteredUrl, /cites:W2123456789/);
  assert.match(filteredUrl, /sort=cited_by_count:desc/);

  const normalized = sentinel.normalizeFrontierResults(
    [
      {
        id: "https://openalex.org/W1001",
        display_name: "A Library on a Piece of Paper: Folding and Signed Spurts",
        type: "preprint",
        publication_year: 2026,
        doi: "https://doi.org/10.5281/zenodo.25584798",
        cited_by_count: 0,
        authorships: [{ author: { display_name: "Larry Brunken" } }],
        primary_location: { source: { display_name: "Zenodo", type: "repository" } },
      },
      {
        id: "https://openalex.org/W1002",
        display_name: "A Library on a Piece of Paper: folding and signed spurts",
        type: "preprint",
        publication_year: 2026,
        doi: "https://doi.org/10.5281/zenodo.25584855",
        cited_by_count: 2,
        authorships: [{ author: { display_name: "Larry Brunken" } }],
        primary_location: { source: { display_name: "Zenodo", type: "repository" } },
        best_oa_location: { pdf_url: "https://zenodo.org/records/25584855/files/paper.pdf" },
      },
      {
        id: "https://openalex.org/W1003",
        display_name: "JOURNAL OF HUMANITIES AND SOCIAL STUDIES",
        type: "article",
        publication_year: 2026,
        doi: "https://doi.org/10.48047/jhss",
        authorships: [],
        primary_location: { source: { display_name: "Journal of Humanities and Social Studies", type: "journal" } },
      },
    ],
    { libraryItems: [] }
  );
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].openAlexId, "W1002");
});

test("3-Mode Zotero Destination Catalog indexes Personal & Shared Group Libraries, _Frontier_Inbox, Tree & Quick Targets", () => {
  const catalog = sentinel.buildImportDestinationsCatalog(
    [
      {
        scopeId: "users/0",
        name: "My Library",
        type: "user",
        editable: true,
        itemCount: 1560,
        collections: [
          { key: "COLPAR01", name: "01_Dissertation", parentCollection: false, itemCount: 40 },
          { key: "COLCHD01", name: "Methods", parentCollection: "COLPAR01", itemCount: 12 },
        ],
      },
      {
        scopeId: "groups/901",
        name: "LabGroup",
        type: "group",
        editable: true,
        itemCount: 18,
        collections: [
          { key: "DEVINBOX", name: "_Frontier_Inbox", parentCollection: false, itemCount: 4 },
        ],
      },
      {
        scopeId: "groups/902",
        name: "SeminarArchive",
        type: "group",
        editable: true,
        itemCount: 95,
        collections: [
          { key: "JBFAM001", name: "Education", parentCollection: false, itemCount: 22 },
        ],
      },
      {
        scopeId: "groups/903",
        name: "ReadOnlyPublic",
        type: "group",
        editable: false,
        itemCount: 10,
        collections: [{ key: "ROCOL001", name: "Archive", parentCollection: false }],
      },
    ],
    {
      includeInbox: true,
      activeTarget: { scopeId: "users/0", collectionKey: "COLCHD01" },
      recentIds: ["groups/902::col:JBFAM001"],
    }
  );

  assert.equal(catalog.personalLibraries.length, 1);
  assert.equal(catalog.groupLibraries.length, 3);
  assert.equal(catalog.editableGroupLibraries.length, 2);
  assert.equal(catalog.readOnlyGroupLibraries.length, 1);
  assert.ok(!catalog.byDestId.has("groups/903::root"), "Read-only group library should not register writable destination");

  // LabGroup already has _Frontier_Inbox -> autoCreate is false and no duplicate folder row
  const devInbox = sentinel.resolveImportDestination(catalog, "groups/901::inbox");
  assert.equal(devInbox.isGroup, true);
  assert.equal(devInbox.libraryName, "LabGroup");
  assert.equal(devInbox.inboxExists, true);
  assert.equal(devInbox.autoCreate, false);
  assert.equal(devInbox.collectionKey, "DEVINBOX");

  // SeminarArchive does not yet have _Frontier_Inbox -> autoCreate is true, and root + collection are selectable
  const jbInbox = sentinel.resolveImportDestination(catalog, "groups/902::inbox");
  assert.equal(jbInbox.autoCreate, true);
  const jbRoot = sentinel.resolveImportDestination(catalog, "groups/902::root");
  assert.equal(jbRoot.kind, "root");
  assert.equal(jbRoot.libraryName, "SeminarArchive");

  // Mode 1: Search finds Shared Libraries by name or "shared" keyword
  const searchJb = sentinel.filterImportDestinations(catalog, { mode: "search", query: "seminar" });
  assert.equal(searchJb.items.length, 3); // inbox, root, Education
  assert.ok(searchJb.items.every((d) => d.scopeId === "groups/902"));

  // Mode 2: Tree scopes to selected library and auto-expands matching nested branches
  const treeMy = sentinel.filterImportDestinations(catalog, { mode: "tree", selectedScopeId: "users/0", query: "methods" });
  assert.equal(treeMy.selectedLibrary.scopeId, "users/0");
  assert.equal(treeMy.treeEntries.length, 1);
  assert.equal(treeMy.treeEntries[0].autoExpand, true);
  assert.equal(treeMy.treeEntries[0].children[0].node.pathLabel, "01_Dissertation / Methods");

  // Mode 3: Shared & Quick exposes dedicated Shared Library cards + recent destinations
  const sharedView = sentinel.filterImportDestinations(catalog, { mode: "shared" });
  assert.equal(sharedView.sharedCards.length, 3);
  assert.equal(sharedView.recentTargets.length, 1);
  assert.equal(sharedView.recentTargets[0].destId, "groups/902::col:JBFAM001");

  const btnParts = sentinel.formatDestinationButtonParts(jbInbox);
  assert.equal(btnParts.scopeBadge, "SeminarArchive");
  assert.equal(btnParts.isGroup, true);
  assert.match(btnParts.targetText, /_Frontier_Inbox \(auto-create\)/);
});

test("Bidirectional OpenAlex snowballing (cites + cited_by), OA readiness telemetry gauge, and lens filtering", () => {
  const backwardUrl = sentinel.buildOpenAlexFrontierUrl("", {
    days: 30,
    referencedByWorkId: "https://openalex.org/W2741809807",
    sort: "cited",
  });
  assert.match(backwardUrl, /cited_by:W2741809807/);
  assert.equal(
    backwardUrl.includes("from_publication_date"),
    false,
    "Backward reference snowballing must default to all-time so foundational older references are not clipped by 30d window"
  );

  const sampleWorks = [
    {
      uid: "W1",
      openAlexId: "W1",
      title: "Foundational art authenticity study",
      proposedApaTitle: "Foundational art authenticity study",
      authorsLabel: "Newman, G.",
      year: "2019",
      publicationTitle: "Cognition",
      oaPdfUrl: "https://example.org/w1.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 84,
      existingItem: { key: "LIB01", citekey: "newman2019" },
    },
    {
      uid: "W2",
      openAlexId: "W2",
      title: "Emerging provenance cues in digital galleries",
      proposedApaTitle: "Emerging provenance cues in digital galleries",
      authorsLabel: "Sato, K.",
      year: "2026",
      publicationTitle: "Psychology of Aesthetics",
      oaPdfUrl: "",
      isOa: false,
      isJournalArticle: true,
      citedByCount: 4,
      existingItem: null,
    },
    {
      uid: "W3",
      openAlexId: "W3",
      title: "Open-access museum eye-tracking replication",
      proposedApaTitle: "Open-access museum eye-tracking replication",
      authorsLabel: "Okonkwo, T.",
      year: "2025",
      publicationTitle: "PLOS ONE",
      oaPdfUrl: "https://example.org/w3.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 16,
      existingItem: null,
    },
  ];

  const tel = sentinel.summarizeFrontierTelemetry(sampleWorks);
  assert.equal(tel.total, 3);
  assert.equal(tel.totalCount, 3);
  assert.equal(tel.oaPdfCount, 2);
  assert.equal(tel.oaPct, 67);
  assert.equal(tel.newCount, 2);
  assert.equal(tel.newToLibraryCount, 2);
  assert.equal(tel.inLibraryCount, 1);
  assert.equal(tel.highImpactCount, 2);

  assert.equal(sentinel.filterFrontierResultsByLens(sampleWorks, "oa", "").length, 2);
  assert.equal(sentinel.filterFrontierResultsByLens(sampleWorks, "new", "").length, 2);
  assert.equal(sentinel.filterFrontierResultsByLens(sampleWorks, "impact", "").length, 2);
  assert.equal(sentinel.filterFrontierResultsByLens(sampleWorks, "all", "okonkwo").length, 1);

  for (const theme of ["dark", "light"]) {
    const svg = sentinel.renderFrontierTelemetryGaugeSVG(tel, theme);
    assert.match(svg, /^<svg\b[\s\S]*67%[\s\S]*2\/3 OA[\s\S]*<\/svg>$/);
  }
});

test("parseBibliographyBlock splits numbered, APA single-spaced PDF blocks, and flags $0.00 offline library matches", () => {
  const lib = [
    {
      id: "users/0:NEWM19",
      key: "NEWM19",
      citekey: "newman2019",
      title: "The psychology of authenticity",
      year: "2019",
      doi: "10.1177/0963721419831990",
      hasPdf: true,
    },
  ];

  const apaSingleSpacedPdfSelection = [
    "References",
    "Newman, G. E. (2019). The psychology of authen-",
    "ticity. Current Directions in Psychological Science, 28(3), 231-236. https://doi.org/10.1177/0963721419831990",
    "Leder, H., Belke, B., Oeberst, A., & Augustin, D. (2004). A model of aesthetic appreciation and aesthetic judgments. British Journal of Psychology, 95(4), 489-508.",
    "412",
    "Benjamin, W. (1935). The work of art in the age of mechanical reproduction. Zeitschrift für Sozialforschung, 5(1), 40-68.",
  ].join("\n");

  const blocks = sentinel.parseBibliographyBlock(apaSingleSpacedPdfSelection, { libraryItems: lib });
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].doi, "10.1177/0963721419831990");
  assert.equal(blocks[0].titleQuery, "The psychology of authenticity");
  assert.ok(sentinel.buildCitationChaserLookupUrls(blocks[0]).crossrefUrl.includes("10.1177"));
  assert.equal(blocks[0].parsed.doi, "10.1177/0963721419831990");
  assert.match(blocks[0].parsed.cleaned, /psychology of authenticity/i);
  assert.ok(blocks[0].existingItem, "First entry should match existing library item offline at $0.00");
  assert.equal(blocks[0].existingItem.citekey, "newman2019");
  assert.equal(blocks[1].parsed.firstAuthor, "Leder");
  assert.equal(blocks[1].parsed.year, "2004");
  assert.equal(blocks[1].existingItem, null);
  assert.equal(blocks[2].parsed.firstAuthor, "Benjamin");
  assert.equal(blocks[2].parsed.year, "1935");

  const numbered = [
    "[1] Sato, K. (2025). Digital aura in virtual museums. Journal of Art Studies, 14(2), 10-28.",
    "    doi:10.1000/jas.2025.01",
    "[2] Okonkwo, T. (2026). Multimodal provenance markers. arXiv:2601.04321.",
  ].join("\n");
  const numBlocks = sentinel.parseBibliographyBlock(numbered);
  assert.equal(numBlocks.length, 2);
  assert.equal(numBlocks[0].parsed.doi, "10.1000/jas.2025.01");
  assert.equal(numBlocks[1].parsed.arxivId, "2601.04321");

  const oaMulti = sentinel.parseCitationChaserCandidates(
    {
      results: [
        {
          id: "https://openalex.org/W901",
          display_name: "The Psychology of Authenticity",
          publication_year: 2019,
          doi: "https://doi.org/10.1177/0963721419831990",
          cited_by_count: 215,
          authorships: [{ author: { display_name: "George E. Newman" } }],
          abstract_inverted_index: { Authenticity: [0], shapes: [1], value: [2] },
        },
        {
          id: "https://openalex.org/W902",
          display_name: "Art and Authenticity Reconsidered",
          publication_year: 2024,
          cited_by_count: 11,
          authorships: [{ author: { display_name: "Paul Bloom" } }],
        },
      ],
    },
    "openalex",
    { libraryItems: lib, maxResults: 4 }
  );
  assert.equal(oaMulti.length, 2);
  assert.equal(oaMulti[0].openAlexId, "W901");
  assert.equal(oaMulti[0].abstractText, "Authenticity shapes value");
  assert.equal(oaMulti[0].proposedApaTitle, "The psychology of authenticity");
  assert.equal(oaMulti[0].existingItem.citekey, "newman2019");

  // Battery 08 F01 & F02 regression: wrapped DOI on its own line + ALL-CAPS PDF running headers & Page X of Y footers
  const pdfWrappedDoiAndRunningHeaders = [
    "Goodman, N. (1968). Languages of art: An approach to a theory of sym-",
    "bols. Bobbs-Merrill.",
    "JOURNAL OF AESTHETICS AND ART CRITICISM",
    "Page 17 of 23",
    "Newman, G. E., & Bloom, P. (2012). Art and authenticity: The importance of originals in judg-",
    "ments of value. Journal of Experimental Psychology: General, 141(3), 558–569.",
    "https://doi.org/10.1037/a0026035",
    "Zeilinger, M. (2018). Digital art as monetised graphics: Enforcing intellectual property on the block-",
    "chain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const pdfParsed = sentinel.parseBibliographyBlock(pdfWrappedDoiAndRunningHeaders);
  assert.equal(pdfParsed.length, 3, "must yield 3 clean entries without merging Goodman+Newman or stealing Newman's DOI into Zeilinger");
  assert.equal(pdfParsed[0].firstAuthor, "Goodman");
  assert.equal(pdfParsed[0].year, "1968");
  assert.equal(pdfParsed[0].doi, "");
  assert.ok(!/JOURNAL OF AESTHETICS/i.test(pdfParsed[0].cleaned));
  assert.equal(pdfParsed[1].firstAuthor, "Newman");
  assert.equal(pdfParsed[1].year, "2012");
  assert.equal(pdfParsed[1].doi, "10.1037/a0026035");
  assert.equal(pdfParsed[2].firstAuthor, "Zeilinger");
  assert.equal(pdfParsed[2].year, "2018");
  assert.equal(pdfParsed[2].doi, "");

  // Mixed bare-DOI lines followed by an APA entry
  const mixedBareIds = [
    "https://doi.org/10.1037/aca0000026",
    "10.1037/a0026035",
    "Zeilinger, M. (2018). Digital art as monetised graphics: Enforcing intellectual property on the blockchain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const mixedParsed = sentinel.parseBibliographyBlock(mixedBareIds);
  assert.equal(mixedParsed.length, 3);
  assert.equal(mixedParsed[0].doi, "10.1037/aca0000026");
  assert.equal(mixedParsed[1].doi, "10.1037/a0026035");
  assert.equal(mixedParsed[2].firstAuthor, "Zeilinger");
  assert.equal(mixedParsed[2].doi, "");
});
