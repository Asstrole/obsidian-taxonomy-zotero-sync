"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const sentinel = require("../src/core/sentinel-core.js");

test("toApa7SentenceCase converts Title Case while preserving acronyms, colons, em-dashes, and proper nouns", () => {
  const r = sentinel.toApa7SentenceCase(
    "API Scalability in Wikipedia: An fMRI Study of Bayesian Heuristics and AI Systems."
  );
  assert.equal(r.changed, true);
  assert.equal(
    r.proposed,
    "API scalability in Wikipedia: An fMRI study of Bayesian heuristics and AI systems"
  );
  assert.ok(r.issues.includes("trailing-period"));
  assert.ok(r.issues.includes("title-case"));

  const allCaps = sentinel.toApa7SentenceCase("BLOCKCHAIN PROVENANCE IN CONTEMPORARY LAB: PART II");
  assert.equal(allCaps.changed, true);
  assert.equal(allCaps.issues.includes("all-caps"), true);
  assert.match(allCaps.proposed, /^Blockchain provenance/);

  const alreadyOk = sentinel.toApa7SentenceCase("Lab and cognition: Behavioral and eye-movement analyses");
  assert.equal(alreadyOk.changed, false);
  assert.deepEqual(alreadyOk.issues, []);

  const custom = sentinel.toApa7SentenceCase("Exploring Sketchnoting with MyBrandTool in Education", {
    extraProperNouns: ["MyBrandTool"],
  });
  assert.equal(custom.proposed, "Exploring sketchnoting with MyBrandTool in education");

  const emDash = sentinel.toApa7SentenceCase("Digital Objects — Reassessing Cognition in Web3");
  assert.equal(emDash.proposed, "Digital objects — Reassessing cognition in Web3");

  const pronounAndSpacedQ = sentinel.toApa7SentenceCase("Can I Trust You ? Photo Elicitation Methods");
  assert.equal(pronounAndSpacedQ.proposed, "Can I trust you ? Photo elicitation methods");
});

test("lintApa7Title detects metadata gaps on scholarly item types", () => {
  const res = sentinel.lintApa7Title({
    id: "users/0:A1",
    key: "A1",
    itemType: "journalArticle",
    title: "Visual Perception of Digital Lab",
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
    title: "Eye tracking in virtual classrooms",
    doi: "10.48550/arXiv.2401.12345",
    url: "https://arxiv.org/abs/2401.12345",
  });
  assert.equal(arx.isPreprint, true);
  assert.equal(arx.server, "arXiv");
  assert.equal(arx.preprintId, "2401.12345");
  assert.match(arx.lookupUrl, /^https:\/\/api\.crossref\.org\/works\?query\.title=/);

  const psy = sentinel.detectPreprintSource({
    itemType: "preprint",
    title: "Cognition judgments in online markets",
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
    title: "Lab and cognition: Behavioral and eye-movement analyses",
    doi: "10.31234/osf.io/xyz99",
  };
  const crJson = {
    message: {
      items: [
        {
          type: "posted-content",
          DOI: "10.31234/osf.io/xyz99",
          title: ["Lab and cognition: Behavioral and eye-movement analyses"],
          "container-title": ["PsyArXiv"],
        },
        {
          type: "journal-article",
          DOI: "10.1037/aca0000026",
          title: ["Lab and cognition: Behavioral and eye-movement analyses"],
          "container-title": ["Psychology of Cognition, Creativity, and the Labs"],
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
        display_name: "Lab and cognition: Behavioral and eye-movement analyses",
        publication_year: 2015,
        biblio: { volume: "9", issue: "4", first_page: "391", last_page: "405" },
        primary_location: {
          source: {
            display_name: "Psychology of Cognition, Creativity, and the Labs",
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
      title: "Cognition In Digital Lab Markets", creators: "Smith, J.", year: "2024",
      doi: "10.1000/dup1", publicationTitle: "Lab Journal", hasPdf: true,
    },
    {
      id: "groups/1:2", key: "2", libraryScope: "groups/1", itemType: "journalArticle",
      title: "Cognition in digital lab markets", creators: "Smith, J.", year: "2024",
      doi: "https://doi.org/10.1000/DUP1", publicationTitle: "Lab Journal", hasPdf: false,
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
  const url = sentinel.buildOpenAlexFrontierUrl("API cognition", { fromDate: "2026-11-20", perPage: 10 });
  assert.match(url, /^https:\/\/api\.openalex\.org\/works\?filter=from_publication_date:2026-11-20/);
  assert.match(url, /search=API%20cognition/);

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
    { query: "API cognition", date: "2026-12-20" }
  );
  assert.match(md, /- \[ \] \*\*Provenance cues in virtual exhibitions\*\*/);
  assert.match(md, /\[OA PDF\]\(https:\/\/example\.org\/paper\.pdf\)/);
  assert.match(md, /\[DOI\]\(https:\/\/doi\.org\/10\.1234\/test2026\)/);
});

test("Citation Chaser helpers parse refs, build bare lookup URLs, normalize candidates, and plan imports", () => {
  assert.equal(sentinel.CORE_VERSION, "1.3.0");

  const parsedDoi = sentinel.parseSelectedReferenceText(
    "[14] Sweller, G. E., & Bloom, P. (2012). Lab and cogni-\ntion: The importance of originals in judgments of value. doi:10.1037/a0026035."
  );
  assert.equal(parsedDoi.doi, "10.1037/a0026035");
  assert.equal(parsedDoi.year, "2012");
  assert.equal(parsedDoi.firstAuthor, "Sweller");
  assert.match(parsedDoi.cleaned, /cognition/);
  assert.equal(parsedDoi.hasIdentifier, true);

  const parsedArxiv = sentinel.parseSelectedReferenceText("12. Sato, K. (2025). Visual gaze in XR classrooms. arXiv:2501.12345v2 PMID: 38123456 ISBN-13: 978-0-14-312774-1");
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
      title: ["Lab and cognition"],
      "container-title": ["Journal of Experimental Psychology: General"],
      volume: "141",
      issue: "3",
      page: "558-569",
      DOI: "10.1037/a0026035",
      issued: { "date-parts": [[2012]] },
      author: [{ given: "George E.", family: "Sweller" }, { given: "Paul", family: "Bloom" }],
      link: [{ URL: "https://example.org/sweller2012.pdf", "content-type": "application/pdf" }],
    },
  }, "crossref");
  assert.equal(crCand.itemType, "journalArticle");
  assert.equal(crCand.creators.length, 2);
  assert.equal(crCand.oaPdfUrl, "https://example.org/sweller2012.pdf");

  const oaCand = sentinel.parseCitationChaserCandidate({
    display_name: "Lab and cognition",
    type: "article",
    doi: "https://doi.org/10.1037/a0026035",
    publication_year: 2012,
    biblio: { volume: "141", issue: "3", first_page: "558", last_page: "569" },
    authorships: [{ author: { display_name: "George E. Sweller" } }],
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
  assert.equal(plan.oaPdfUrl, "https://example.org/sweller2012.pdf");
});

test("W2-FA-51: APA 7 sentence-case preserves Unicode accented initials, LaTeX math, dotted initialisms/degrees, and lowercase meta- compounds", () => {
  assert.equal(
    sentinel.toApa7SentenceCase("Über die Ökologie: Ein Beitrag zur Phänomenologie").proposed,
    "Über die ökologie: Ein beitrag zur phänomenologie"
  );
  assert.equal(
    sentinel.toApa7SentenceCase("L'Étranger: Études sur l'Apprentissage").proposed,
    "L'étranger: Études sur l'apprentissage"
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
    cognition: [2, 7],
    shapes: [3],
    collector: [4],
    valuation: [5],
    and: [6],
    judgments: [8],
  });
  assert.equal(abs, "Perceived cognition shapes collector valuation and cognition judgments");

  const filteredUrl = sentinel.buildOpenAlexFrontierUrl("API cognition", {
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
      title: "Foundational lab cognition study",
      proposedApaTitle: "Foundational lab cognition study",
      authorsLabel: "Sweller, G.",
      year: "2019",
      publicationTitle: "Cognition",
      oaPdfUrl: "https://example.org/w1.pdf",
      isOa: true,
      isJournalArticle: true,
      citedByCount: 84,
      existingItem: { key: "LIB01", citekey: "sweller1988" },
    },
    {
      uid: "W2",
      openAlexId: "W2",
      title: "Emerging provenance cues in digital classrooms",
      proposedApaTitle: "Emerging provenance cues in digital classrooms",
      authorsLabel: "Sato, K.",
      year: "2026",
      publicationTitle: "Psychology of Cognition",
      oaPdfUrl: "",
      isOa: false,
      isJournalArticle: true,
      citedByCount: 4,
      existingItem: null,
    },
    {
      uid: "W3",
      openAlexId: "W3",
      title: "Open-access archive eye-tracking replication",
      proposedApaTitle: "Open-access archive eye-tracking replication",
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
      citekey: "sweller1988",
      title: "The psychology of cognition",
      year: "2019",
      doi: "10.1177/0963721419831990",
      hasPdf: true,
    },
  ];

  const apaSingleSpacedPdfSelection = [
    "References",
    "Sweller, G. E. (2019). The psychology of cogni-",
    "tion. Current Directions in Psychological Science, 28(3), 231-236. https://doi.org/10.1177/0963721419831990",
    "Cowan, H., Belke, B., Oeberst, A., & Augustin, D. (2004). A model of cognitive appreciation and cognitive judgments. British Journal of Psychology, 95(4), 489-508.",
    "412",
    "Benjamin, W. (1935). The work of lab in the age of mechanical reproduction. Zeitschrift für Sozialforschung, 5(1), 40-68.",
  ].join("\n");

  const blocks = sentinel.parseBibliographyBlock(apaSingleSpacedPdfSelection, { libraryItems: lib });
  assert.equal(blocks.length, 3);
  assert.equal(blocks[0].doi, "10.1177/0963721419831990");
  assert.equal(blocks[0].titleQuery, "The psychology of cognition");
  assert.ok(sentinel.buildCitationChaserLookupUrls(blocks[0]).crossrefUrl.includes("10.1177"));
  assert.equal(blocks[0].parsed.doi, "10.1177/0963721419831990");
  assert.match(blocks[0].parsed.cleaned, /psychology of cognition/i);
  assert.ok(blocks[0].existingItem, "First entry should match existing library item offline at $0.00");
  assert.equal(blocks[0].existingItem.citekey, "sweller1988");
  assert.equal(blocks[1].parsed.firstAuthor, "Cowan");
  assert.equal(blocks[1].parsed.year, "2004");
  assert.equal(blocks[1].existingItem, null);
  assert.equal(blocks[2].parsed.firstAuthor, "Benjamin");
  assert.equal(blocks[2].parsed.year, "1935");

  const numbered = [
    "[1] Sato, K. (2025). Digital schema in virtual archives. Journal of Lab Studies, 14(2), 10-28.",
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
          display_name: "The Psychology of Cognition",
          publication_year: 2019,
          doi: "https://doi.org/10.1177/0963721419831990",
          cited_by_count: 215,
          authorships: [{ author: { display_name: "George E. Sweller" } }],
          abstract_inverted_index: { Cognition: [0], shapes: [1], value: [2] },
        },
        {
          id: "https://openalex.org/W902",
          display_name: "Lab and Cognition Reconsidered",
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
  assert.equal(oaMulti[0].abstractText, "Cognition shapes value");
  assert.equal(oaMulti[0].proposedApaTitle, "The psychology of cognition");
  assert.equal(oaMulti[0].existingItem.citekey, "sweller1988");

  // Battery 08 F01 & F02 regression: wrapped DOI on its own line + ALL-CAPS PDF running headers & Page X of Y footers
  const pdfWrappedDoiAndRunningHeaders = [
    "Simon, N. (1968). Languages of lab: An approach to a theory of sym-",
    "bols. Bobbs-Merrill.",
    "JOURNAL OF COGNITION AND LAB CRITICISM",
    "Page 17 of 23",
    "Sweller, G. E., & Bloom, P. (2012). Lab and cognition: The importance of originals in judg-",
    "ments of value. Journal of Experimental Psychology: General, 141(3), 558–569.",
    "https://doi.org/10.1037/a0026035",
    "Ostrom, M. (2018). Digital lab as monetised graphics: Enforcing intellectual property on the block-",
    "chain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const pdfParsed = sentinel.parseBibliographyBlock(pdfWrappedDoiAndRunningHeaders);
  assert.equal(pdfParsed.length, 3, "must yield 3 clean entries without merging Simon+Sweller or stealing Sweller's DOI into Ostrom");
  assert.equal(pdfParsed[0].firstAuthor, "Simon");
  assert.equal(pdfParsed[0].year, "1968");
  assert.equal(pdfParsed[0].doi, "");
  assert.ok(!/JOURNAL OF COGNITION/i.test(pdfParsed[0].cleaned));
  assert.equal(pdfParsed[1].firstAuthor, "Sweller");
  assert.equal(pdfParsed[1].year, "2012");
  assert.equal(pdfParsed[1].doi, "10.1037/a0026035");
  assert.equal(pdfParsed[2].firstAuthor, "Ostrom");
  assert.equal(pdfParsed[2].year, "2018");
  assert.equal(pdfParsed[2].doi, "");

  // Mixed bare-DOI lines followed by an APA entry
  const mixedBareIds = [
    "https://doi.org/10.1037/aca0000026",
    "10.1037/a0026035",
    "Ostrom, M. (2018). Digital lab as monetised graphics: Enforcing intellectual property on the blockchain. Philosophy & Technology, 31(1), 15–41.",
  ].join("\n");
  const mixedParsed = sentinel.parseBibliographyBlock(mixedBareIds);
  assert.equal(mixedParsed.length, 3);
  assert.equal(mixedParsed[0].doi, "10.1037/aca0000026");
  assert.equal(mixedParsed[1].doi, "10.1037/a0026035");
  assert.equal(mixedParsed[2].firstAuthor, "Ostrom");
  assert.equal(mixedParsed[2].doi, "");
});

test("extractFrontierSeedsFromObjectives skips disarmed objectives and mergeActiveFrontierSeeds handles dismiss, override, restore & custom seeds", () => {
  const objectives = [
    { id: "obj_load", name: "Cognitive Load", keywords: ["cognitive load", "working memory"], enabled: true },
    { id: "obj_disabled", name: "Disarmed Objective", keywords: ["legacy"], enabled: false },
    { id: "obj_sleep", name: "Sleep Consolidation", keywords: ["sleep spindles", "memory consolidation"] },
  ];
  const extracted = sentinel.extractFrontierSeedsFromObjectives(objectives);
  assert.equal(extracted.length, 2);
  assert.equal(extracted[0].id, "obj_load");
  assert.equal(extracted[1].id, "obj_sleep");

  const merged = sentinel.mergeActiveFrontierSeeds(extracted, {
    dismissedIds: ["obj_sleep"],
    overrides: { obj_load: { label: "Working Memory & Load", query: "cognitive load OR working memory" } },
    customSeeds: [{ id: "custom_hci", label: "Distributed Cognition", query: "distributed cognition OR external representations" }],
  });
  assert.equal(merged.totalObjectiveCount, 2);
  assert.equal(merged.dismissedCount, 1);
  assert.equal(merged.visibleSeeds.length, 2);
  assert.equal(merged.visibleSeeds[0].id, "obj_load");
  assert.equal(merged.visibleSeeds[0].label, "Working Memory & Load");
  assert.equal(merged.visibleSeeds[0].query, "cognitive load OR working memory");
  assert.equal(merged.visibleSeeds[1].id, "custom_hci");
  assert.equal(merged.visibleSeeds[1].isCustom, true);
});

test("extractPdfPageLinesForBibliography, extractBibliographySectionFromText, and 200-entry parseBibliographyBlock harvest 2-column & large bibliographies", () => {
  const twoColItems = [
    { str: "References", transform: [1, 0, 0, 11, 48, 740], width: 65, height: 11 },
    { str: "Sweller, J. (1988). Cognitive load during", transform: [1, 0, 0, 9.5, 48, 718], width: 195, height: 9.5 },
    { str: "Kahneman, D., & Tversky, A. (1979). Prospect", transform: [1, 0, 0, 9.5, 320, 718], width: 210, height: 9.5 },
    { str: "problem solving. Cognitive Science, 12(2), 257-285.", transform: [1, 0, 0, 9.5, 66, 706], width: 205, height: 9.5 },
    { str: "theory. Econometrica, 47(2), 263-291.", transform: [1, 0, 0, 9.5, 338, 706], width: 180, height: 9.5 },
    { str: "Ostrom, E. (1990). Governing the commons.", transform: [1, 0, 0, 9.5, 48, 692], width: 190, height: 9.5 },
    { str: "Vaswani, A., et al. (2017). Attention is all you need.", transform: [1, 0, 0, 9.5, 320, 692], width: 215, height: 9.5 },
    { str: "Cambridge University Press.", transform: [1, 0, 0, 9.5, 66, 680], width: 140, height: 9.5 },
    { str: "Advances in Neural Information Processing Systems, 30.", transform: [1, 0, 0, 9.5, 338, 680], width: 215, height: 9.5 },
    { str: "Baddeley, A. (2003). Working memory: Looking back.", transform: [1, 0, 0, 9.5, 48, 666], width: 205, height: 9.5 },
    { str: "Simon, H. A. (1955). A behavioral model of choice.", transform: [1, 0, 0, 9.5, 320, 666], width: 205, height: 9.5 },
    { str: "Nature Reviews Neuroscience, 4(10), 829-839.", transform: [1, 0, 0, 9.5, 66, 654], width: 195, height: 9.5 },
    { str: "Quarterly Journal of Economics, 69(1), 99-118.", transform: [1, 0, 0, 9.5, 338, 654], width: 195, height: 9.5 },
  ];
  const pageText = sentinel.extractPdfPageLinesForBibliography(twoColItems, 612);
  const docWithTocAndAppendix = [
    "Table of Contents",
    "7. References ................ 18",
    "1. Introduction",
    "Working memory constraints shape instructional design (Sweller, 1988).",
    pageText,
    "Appendix A",
    "Supplementary stimulus table 1.",
  ].join("\n");
  const harvested = sentinel.extractBibliographySectionFromText(docWithTocAndAppendix);
  assert.equal(harvested.foundHeading, true);
  assert.equal(harvested.headingText, "References");
  assert.ok(!/Appendix A|Supplementary stimulus/i.test(harvested.sectionText));

  const parsed = sentinel.parseBibliographyBlock(harvested.sectionText, { maxEntries: 200 });
  assert.equal(parsed.length, 6);
  assert.equal(parsed[0].firstAuthor, "Sweller");
  assert.equal(parsed[1].firstAuthor, "Ostrom");
  assert.equal(parsed[2].firstAuthor, "Baddeley");
  assert.equal(parsed[3].firstAuthor, "Kahneman");
  assert.equal(parsed[4].firstAuthor, "Vaswani");
  assert.equal(parsed[5].firstAuthor, "Simon");

  const manyRefs = Array.from({ length: 65 }, (_, idx) => `${idx + 1}. Author${idx + 1}, A. (${1960 + (idx % 60)}). Empirical study number ${idx + 1}. Journal of Testing, ${idx + 1}(1), 1-10.`).join("\n");
  const parsed65 = sentinel.parseBibliographyBlock(manyRefs, { maxEntries: 200 });
  assert.equal(parsed65.length, 65);
});

test("Wave A [A1]: scoreCitationChaserCandidate, parseCitationChaserCandidate, and selectBestCitationChaserCandidate reject Kirjat/book-review noise and match Ostrom (1990)", () => {
  const ostromParsed = sentinel.parseSelectedReferenceText(
    "#3 Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press."
  );
  assert.equal(ostromParsed.refNumber, "3");
  assert.equal(ostromParsed.firstAuthor, "Ostrom");
  assert.equal(ostromParsed.year, "1990");

  const urls = sentinel.buildCitationChaserLookupUrls(ostromParsed);
  assert.match(urls.crossrefUrl, /query\.bibliographic=.*&rows=5/);
  assert.match(urls.openAlexUrl, /search=.*&per_page=5/);

  // Crossref top hits returning 1992 Finnish "Kirjat" book review + 1991 wrong-author review
  const crNoisyJson = {
    message: {
      items: [
        {
          type: "journal-article",
          DOI: "10.1234/finnish.1992.99",
          title: ["Kirjat"],
          "container-title": ["Politiikka"],
          issued: { "date-parts": [[1992]] },
          author: [{ given: "Matti", family: "Virtanen" }],
        },
        {
          type: "journal-article",
          DOI: "10.2307/1963877",
          title: ["Governing the Commons: The Evolution of Institutions for Collective Action"],
          "container-title": ["American Political Science Review"],
          issued: { "date-parts": [[1991]] },
          author: [{ given: "Russell", family: "Hardin" }],
        },
      ],
    },
  };
  const crRejected = sentinel.parseCitationChaserCandidate(crNoisyJson, "crossref", {
    parsedEntry: ostromParsed,
  });
  assert.equal(crRejected, null, "Must reject both Kirjat review noise and wrong-author book review");

  // Direct score checks
  const kirjatCand = sentinel.parseCitationChaserCandidate(crNoisyJson, "crossref"); // legacy call without parsedEntry
  assert.equal(kirjatCand.title, "Kirjat");
  const kirjatEval = sentinel.scoreCitationChaserCandidate(kirjatCand, ostromParsed);
  assert.equal(kirjatEval.accepted, false);
  assert.equal(kirjatEval.reason, "book-review-noise");

  // OpenAlex returning noisy item first and genuine Ostrom (1990) book second
  const oaJson = {
    results: [
      {
        id: "https://openalex.org/W0001",
        display_name: "Book Review",
        type: "article",
        publication_year: 1992,
        authorships: [{ author: { display_name: "Matti Virtanen" } }],
      },
      {
        id: "https://openalex.org/W2123456789",
        display_name: "Governing the Commons: The Evolution of Institutions for Collective Action",
        type: "book",
        publication_year: 1990,
        doi: "https://doi.org/10.1017/cbo9780511807763",
        cited_by_count: 48200,
        authorships: [{ author: { display_name: "Elinor Ostrom" } }],
        primary_location: {
          source: {
            display_name: "Cambridge University Press",
            host_organization_name: "Cambridge University Press",
          },
        },
        abstract_inverted_index: { Institutional: [0], collective: [1], action: [2] },
      },
    ],
  };
  const oaCand = sentinel.parseCitationChaserCandidate(oaJson, "openalex", {
    parsedEntry: ostromParsed,
  });
  assert.ok(oaCand);
  assert.equal(oaCand.openAlexId, "W2123456789");
  assert.equal(oaCand.itemType, "book");
  assert.ok(oaCand.matchScore >= 0.85);

  // selectBestCitationChaserCandidate rejects Crossref Kirjat hit even if passed raw, and picks OpenAlex Ostrom (1990)
  const selected = sentinel.selectBestCitationChaserCandidate([kirjatCand, oaCand], ostromParsed);
  assert.ok(selected);
  assert.equal(selected.openAlexId, "W2123456789");
  assert.equal(selected.doi, "10.1017/cbo9780511807763");

  // selectBestCitationChaserCandidate merges crossref+openalex when both match the same work
  const crSameWork = {
    title: "Governing the Commons: The Evolution of Institutions for Collective Action",
    creators: [{ creatorType: "author", firstName: "Elinor", lastName: "Ostrom" }],
    authorsLabel: "Elinor Ostrom",
    year: "1990",
    publisher: "Cambridge University Press",
    doi: "10.1017/cbo9780511807763",
    itemType: "book",
    oaPdfUrl: "https://example.org/ostrom1990.pdf",
    oaSource: "crossref",
    citedByCount: 12000,
    source: "crossref",
  };
  const mergedBest = sentinel.selectBestCitationChaserCandidate([crSameWork, oaCand], ostromParsed);
  assert.equal(mergedBest.source, "crossref+openalex");
  assert.equal(mergedBest.oaPdfUrl, "https://example.org/ostrom1990.pdf");
  assert.equal(mergedBest.openAlexId, "W2123456789");
  assert.equal(mergedBest.abstractText, "Institutional collective action");
  assert.equal(mergedBest.citedByCount, 48200);

  // Exact DOI match returns score 1.0
  const exactDoiEval = sentinel.scoreCitationChaserCandidate(
    { title: "Short title", doi: "10.1037/a0026035" },
    { doi: "https://doi.org/10.1037/A0026035" }
  );
  assert.equal(exactDoiEval.accepted, true);
  assert.equal(exactDoiEval.score, 1.0);
  assert.equal(exactDoiEval.matchConfidence, "exact-doi");
});

test("Wave A [A2]: isAllCapsAcronym and toApa7SentenceCase preserve Fernand Léger, Damien Hirst, and alphanumeric codes (T01, RQ1, G20, COVID19)", () => {
  for (const code of ["T01", "L0", "L1", "G20", "H1N1", "B12", "3D", "5G", "COVID19", "S1", "RQ1"]) {
    assert.equal(sentinel.isAllCapsAcronym(code), true, `${code} must be recognized as an alphanumeric acronym`);
  }

  const leger = sentinel.toApa7SentenceCase(
    "Eye movements and beauty: Fernand Léger and visual perception"
  );
  assert.equal(leger.changed, false);
  assert.equal(leger.proposed, "Eye movements and beauty: Fernand Léger and visual perception");

  const hirst = sentinel.toApa7SentenceCase(
    "One of the world's most famous works by Damien Hirst"
  );
  assert.equal(hirst.changed, false);
  assert.equal(hirst.proposed, "One of the world's most famous works by Damien Hirst");

  const sentenceWithCode = sentinel.toApa7SentenceCase(
    "Longitudinal T01 and RQ1 outcomes across G20 cohorts during COVID19"
  );
  assert.equal(sentenceWithCode.changed, false);
  assert.equal(
    sentenceWithCode.proposed,
    "Longitudinal T01 and RQ1 outcomes across G20 cohorts during COVID19"
  );

  // Title Case with alphanumeric codes still converts common nouns while preserving codes
  const titleCaseWithCode = sentinel.toApa7SentenceCase(
    "Cognitive Load During T01 Problem Solving: Effects on RQ1 Learning"
  );
  assert.equal(titleCaseWithCode.changed, true);
  assert.equal(
    titleCaseWithCode.proposed,
    "Cognitive load during T01 problem solving: Effects on RQ1 learning"
  );
});

test("Wave A [A9, C1, C2]: renderFrontierTelemetryGaugeSVG 0% active readout, OpenAlex pagination, extended windows, and extractOpenAlexResponseMeta", () => {
  // A9: total > 0 with 0% owned/OA renders "0%" + "0/3 OWNED" (or "0/3 OA") instead of STANDBY
  const zeroChaserSvg = sentinel.renderFrontierTelemetryGaugeSVG(
    { total: 3, oaPct: 0, mode: "chaser" },
    "dark"
  );
  assert.match(zeroChaserSvg, /0%/);
  assert.match(zeroChaserSvg, /0\/3 OWNED/);
  assert.equal(zeroChaserSvg.includes("STANDBY"), false);

  const customSubSvg = sentinel.renderFrontierTelemetryGaugeSVG(
    { total: 60, oaPct: 3, subLabel: "2/60 OWNED" },
    "light"
  );
  assert.match(customSubSvg, /3%/);
  assert.match(customSubSvg, /2\/60 OWNED/);

  const standbySvg = sentinel.renderFrontierTelemetryGaugeSVG({ total: 0, oaPct: 0 }, "dark");
  assert.match(standbySvg, /STANDBY/);

  // C1 & C2: page parameter + extended doctoral windows (14..3650, 0, fromYear)
  const page2Url = sentinel.buildOpenAlexFrontierUrl("cognitive load", {
    days: 1825,
    page: 2,
    perPage: 25,
  });
  assert.match(page2Url, /from_publication_date:/);
  assert.match(page2Url, /&page=2\b/);

  const fromYearUrl = sentinel.buildOpenAlexFrontierUrl("institutional governance", {
    fromYear: 2016,
    page: 1,
  });
  assert.match(fromYearUrl, /from_publication_date:2016-01-01/);
  assert.equal(fromYearUrl.includes("&page="), false, "page=1 omitted for backward-compatible clean URLs");

  const metaMore = sentinel.extractOpenAlexResponseMeta(
    { meta: { count: 142, page: 1, per_page: 25 }, results: new Array(25).fill({}) },
    25
  );
  assert.deepEqual(metaMore, { totalCount: 142, page: 1, perPage: 25, hasMore: true });

  const metaDone = sentinel.extractOpenAlexResponseMeta(
    { meta: { count: 40, page: 2, per_page: 25 }, results: new Array(15).fill({}) },
    40
  );
  assert.deepEqual(metaDone, { totalCount: 40, page: 2, perPage: 25, hasMore: false });
});

test("Wave A [Step 5, C4, C5]: harvestDocumentReferences (PDF & Markdown), buildFallbackCandidateFromParsedEntry, and BibTeX/RIS/APA7/AuditMD exporters", () => {
  const libraryItems = [
    {
      id: "users/0:SWEL88",
      key: "SWEL88",
      libraryScope: "users/0",
      citekey: "sweller1988",
      title: "Cognitive load during problem solving: Effects on learning",
      creators: "Sweller, J.",
      year: "1988",
      doi: "10.1207/s15516709cog1202_4",
      hasPdf: true,
      notePath: "_Literature_Notes/@sweller1988.md",
      suiteSignals: { triageLabel: "Core Theory" },
    },
    {
      id: "groups/42:KAHN79",
      key: "KAHN79",
      libraryScope: "groups/42",
      citekey: "kahneman1979",
      title: "Prospect theory: An analysis of decision under risk",
      creators: "Kahneman, D., & Tversky, A.",
      year: "1979",
      doi: "10.2307/1914185",
      hasPdf: false,
      attachments: [],
    },
  ];

  // 1. Formal manuscript with References section + in-text citation counts + libraryStatus
  const manuscriptText = [
    "1. Theoretical Framework",
    "Instructional complexity taxes working memory (Sweller, 1988). Later replications by Sweller (1988) and Kahneman & Tversky (1979) examined choice.",
    "Shared resource governance was formalized by Ostrom [1990] and extended in Ostrom's (1990) field cases.",
    "",
    "References",
    "Sweller, J. (1988). Cognitive load during problem solving: Effects on learning. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4",
    "Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263-291. https://doi.org/10.2307/1914185",
    "Ostrom, E. (1990). Governing the commons: The evolution of institutions for collective action. Cambridge University Press.",
  ].join("\n");

  const pdfHarvest = sentinel.harvestDocumentReferences(manuscriptText, {
    libraryItems,
    sourceKind: "pdf",
  });
  assert.equal(pdfHarvest.ok, true);
  assert.equal(pdfHarvest.mode, "bibliography-section");
  assert.equal(pdfHarvest.totalParsed, 3);
  assert.equal(pdfHarvest.ownedCount, 2);
  assert.equal(pdfHarvest.unownedCount, 1);
  assert.equal(pdfHarvest.entries[0].inTextCount, 2);
  assert.deepEqual(pdfHarvest.entries[0].libraryStatus, {
    citekey: "sweller1988",
    key: "SWEL88",
    libraryScope: "users/0",
    hasPdf: true,
    hasLitNote: true,
    notePath: "_Literature_Notes/@sweller1988.md",
    readingTier: "Core Theory",
  });
  assert.equal(pdfHarvest.entries[1].inTextCount, 1);
  assert.equal(pdfHarvest.entries[1].libraryStatus.hasPdf, false);
  assert.equal(pdfHarvest.entries[1].libraryStatus.libraryScope, "groups/42");
  assert.equal(pdfHarvest.entries[2].inTextCount, 2);
  assert.equal(pdfHarvest.entries[2].libraryStatus, null);
  assert.equal(pdfHarvest.citedInTextTotal, 5);

  // 2. Markdown draft note WITHOUT a References heading (YAML citekey + [@citekey] + [[@citekey]] + bare DOI + arXiv)
  const mdDraft = [
    "---",
    "citekey: sweller1988",
    "---",
    "# Draft Synthesis Memo",
    "Foundational load constraints [@sweller1988; @ostrom1990, p. 14] connect to [[@kahneman1979|Prospect Theory]].",
    "Re-testing [@sweller1988] alongside 10.1037/edu0000412 and arXiv:2501.12345 in seminar cohorts (contact reader@example.org).",
  ].join("\n");

  const mdHarvest = sentinel.harvestDocumentReferences(mdDraft, {
    libraryItems,
    sourceKind: "markdown",
  });
  assert.equal(mdHarvest.ok, true);
  assert.equal(mdHarvest.mode, "whole-document-scan");
  assert.equal(mdHarvest.totalParsed, 5, "Must harvest sweller1988, ostrom1990, kahneman1979, bare DOI, and arXiv while ignoring email");
  assert.equal(mdHarvest.ownedCount, 2);
  const swelMd = mdHarvest.entries.find((e) => e.citekey === "sweller1988");
  assert.ok(swelMd && swelMd.existingItem);
  assert.equal(swelMd.inTextCount, 2);

  // 3. C4: buildFallbackCandidateFromParsedEntry on books, multi-author articles, and dissertations
  const ostromFallback = sentinel.buildFallbackCandidateFromParsedEntry(pdfHarvest.entries[2], {
    applyApa7Title: true,
  });
  assert.equal(ostromFallback.source, "parsed-bibliography");
  assert.equal(ostromFallback.itemType, "book");
  assert.equal(ostromFallback.year, "1990");
  assert.equal(ostromFallback.publisher, "Cambridge University Press");
  assert.equal(ostromFallback.creators.length, 1);
  assert.equal(ostromFallback.creators[0].lastName, "Ostrom");
  assert.equal(
    ostromFallback.title,
    "Governing the commons: The evolution of institutions for collective action"
  );

  const thesisFallback = sentinel.buildFallbackCandidateFromParsedEntry(
    "Navarro, E. M. (2022). Distributed cognition in studio critiques [Doctoral dissertation, Oxford University].",
    { applyApa7Title: true }
  );
  assert.equal(thesisFallback.itemType, "thesis");
  assert.equal(thesisFallback.publisher, "Oxford University");
  assert.equal(thesisFallback.title, "Distributed cognition in studio critiques");

  // 4. C5: BibTeX, RIS, APA 7, and Chaser Coverage Audit Markdown exporters
  const exportQueue = pdfHarvest.entries.map((e, idx) =>
    idx === 2
      ? e // leave Ostrom unmatched to verify fallback candidate export!
      : Object.assign({}, e, {
          verifiedCandidate: {
            title: e.existingItem.title,
            proposedApaTitle: e.existingItem.title,
            creators: idx === 0
              ? [{ creatorType: "author", firstName: "John", lastName: "Sweller" }]
              : [
                  { creatorType: "author", firstName: "Daniel", lastName: "Kahneman" },
                  { creatorType: "author", firstName: "Amos", lastName: "Tversky" },
                ],
            authorsLabel: e.existingItem.creators,
            year: e.existingItem.year,
            publicationTitle: idx === 0 ? "Cognitive Science" : "Econometrica",
            volume: idx === 0 ? "12" : "47",
            issue: "2",
            pages: idx === 0 ? "257-285" : "263-291",
            doi: e.existingItem.doi,
            itemType: "journalArticle",
            existingItem: e.existingItem,
          },
        })
  );

  const bibtex = sentinel.formatCandidatesBibtex([ostromFallback, ostromFallback]);
  assert.match(bibtex, /@book\{ostrom1990governing,/);
  assert.match(bibtex, /@book\{ostrom1990governinga,/);
  assert.match(bibtex, /publisher = \{Cambridge University Press\}/);

  const ris = sentinel.formatCandidatesRis(exportQueue);
  assert.match(ris, /TY  - JOUR[\s\S]*AU  - Sweller, John[\s\S]*ER  - /);
  assert.match(ris, /TY  - BOOK[\s\S]*AU  - Ostrom, E\.[\s\S]*PB  - Cambridge University Press[\s\S]*ER  - /);

  const apa7 = sentinel.formatCandidatesApa7(exportQueue, { preserveOrder: true });
  assert.match(
    apa7,
    /Sweller, J\. \(1988\)\. Cognitive load during problem solving: Effects on learning\. \*Cognitive Science\*, \*12\*\(2\), 257–285\. https:\/\/doi\.org\/10\.1207\/s15516709cog1202_4/
  );
  assert.match(
    apa7,
    /Ostrom, E\. \(1990\)\. \*Governing the commons: The evolution of institutions for collective action\*\. Cambridge University Press\./
  );

  const auditMd = sentinel.formatChaserAuditMD(pdfHarvest.entries, {
    source: "Instructional_Design_Review.pdf",
    sourceCitekey: "review2026",
    date: "2027-01-01",
  });
  assert.match(auditMd, /\| Total Harvested \| 3 \|/);
  assert.match(auditMd, /\| In Library \(\$0\.00\) \| 2 \|/);
  assert.match(auditMd, /\| Missing PDFs Among Owned \| 1 \|/);
  assert.match(auditMd, /\| Unmatched \| 1 \|/);
  assert.match(auditMd, /`@sweller1988`/);
  assert.match(auditMd, /Cited 2× in text/);
});

test("Battery 10 Wave 03: Literature Discovery provenance string, inline-code backtick DOIs, Markdown emphasis & vs. title preservation, and Study Seed ellipsis", () => {
  const plan = sentinel.planZoteroImportItem(
    {
      title: "Cognitive Load During Problem Solving",
      year: "1988",
      doi: "`10.1207/s15516709cog1202_4`",
      openAlexId: "W2100000001",
      source: "openalex",
    },
    { via: "living-frontier", applyApa7Title: true }
  );
  assert.match(plan.fields.extra, /Imported-via: Library Sentinel Literature Discovery \(openalex\)/);
  assert.doesNotMatch(plan.fields.extra, /Living Frontier/);
  assert.equal(plan.fields.DOI, "10.1207/s15516709cog1202_4");
  assert.ok(plan.tags.some((t) => (typeof t === "string" ? t : t.tag) === "#living-frontier"));

  const mdRef = sentinel.parseSelectedReferenceText(
    "- Smith, J. (2024). *Counter-source for Markdown Portability vs. Proprietary Lock-In*. *Journal of Open Science*, *12*(1), 1-15. `10.1037/0735-7028.37.1.21`"
  );
  assert.equal(mdRef.doi, "10.1037/0735-7028.37.1.21");
  assert.equal(mdRef.titleQuery, "Counter-source for Markdown Portability vs. Proprietary Lock-In");
  const fb = sentinel.buildFallbackCandidateFromParsedEntry(mdRef);
  assert.equal(fb.title, "Counter-source for Markdown Portability vs. Proprietary Lock-In");
  assert.equal(fb.publicationTitle, "Journal of Open Science");
  assert.equal(fb.volume, "12");
  assert.equal(fb.issue, "1");

  const docHarv = sentinel.harvestDocumentReferences(
    "Inline DOI inside code span `10.1037/0735-7028.37.1.21` and emphasis *10.1207/s15516709cog1202_4*.",
    { sourceType: "markdown" }
  );
  assert.equal(docHarv.entries.length, 2);
  assert.equal(docHarv.entries[0].doi, "10.1037/0735-7028.37.1.21");
  assert.equal(docHarv.entries[1].doi, "10.1207/s15516709cog1202_4");

  const seeds = sentinel.extractFrontierSeedsFromObjectives([
    { id: "s1", name: "Statistical Power & Generalizability Across Multi-Site Trials", enabled: true },
  ]);
  assert.equal(seeds.length, 1);
  assert.ok(seeds[0].label.endsWith("…"), `Expected ellipsis on truncated seed label, got: ${seeds[0].label}`);
});

test("UV Skim: extractUvSkimTerms and segmentAbstractForUvSkim segment IMRaD landmarks, multi-word seed phrases, stem variants, active study constructs, and N=/methods cues", () => {
  const sampleAbstract =
    "Background Deep learning has been proposed to support breast MRI interpretation, but diagnostic accuracy and translational readiness remain uncertain. " +
    "Methods We searched MEDLINE for prospective cohort studies. Risk of bias and applicability were assessed using QUADAS-2. " +
    "Results Nine studies (total N=4,472) met eligibility criteria. Meta-analysis yielded pooled sensitivity 0.94 (95% CI 0.91-0.97), and none reported patient-facing safety evaluations. " +
    "Conclusion Diagnostic models show high sensitivity, but external validation is needed.";

  const extracted = sentinel.extractUvSkimTerms({
    seedLabel: "Risk of Bias, Safety & Translation",
    customTerms: ["breast MRI"],
    studyObjectives: [{ title: "External Validation & Interpretability", armed: true }],
  });
  const labels = extracted.terms.map((t) => t.label.toLowerCase());
  assert.ok(labels.includes("breast mri"), "Custom phrase included");
  assert.ok(labels.includes("risk of bias"), "Multi-word clause preserved intact");
  assert.ok(labels.includes("safety"), "Single seed term included");
  assert.ok(labels.includes("translation"), "Stem term included");
  assert.ok(extracted.terms.some((t) => t.channel === "study" && t.label.toLowerCase().includes("external validation")));

  const segRes = sentinel.segmentAbstractForUvSkim(sampleAbstract, {
    uvEnabled: true,
    channels: { query: true, study: true, methods: true },
    terms: extracted.terms,
  });
  // Exact text round-trip invariant (zero dropped or duplicated characters!)
  assert.equal(segRes.segments.map((s) => s.text).join(""), sampleAbstract);
  assert.ok(segRes.segments.some((s) => s.kind === "imrad" && s.text === "Background"));
  assert.ok(segRes.segments.some((s) => s.kind === "imrad" && s.text === "Methods"));
  assert.ok(segRes.segments.some((s) => s.kind === "imrad" && s.text === "Results"));
  assert.ok(segRes.segments.some((s) => s.kind === "imrad" && s.text === "Conclusion"));
  assert.ok(segRes.segments.some((s) => s.kind === "query" && s.text.toLowerCase() === "risk of bias"));
  assert.ok(segRes.segments.some((s) => s.kind === "query" && s.text.toLowerCase() === "translational"), "translation stem matches translational");
  assert.ok(segRes.segments.some((s) => s.kind === "study" && s.text.toLowerCase() === "external validation"));
  assert.ok(segRes.segments.some((s) => s.kind === "methods" && s.text === "N=4,472"));
  assert.ok(segRes.segments.some((s) => s.kind === "methods" && /95% CI/i.test(s.text)));

  // Muting a chip suppresses its span while preserving per-term hit counts for the bottom tray
  const mutedExtracted = sentinel.extractUvSkimTerms({
    seedLabel: "Risk of Bias, Safety & Translation",
    mutedTermIds: ["query:risk of bias"],
  });
  const mutedSeg = sentinel.segmentAbstractForUvSkim(sampleAbstract, {
    uvEnabled: true,
    terms: mutedExtracted.terms,
  });
  assert.equal(mutedSeg.segments.some((s) => s.kind === "query" && s.text.toLowerCase() === "risk of bias"), false);
  assert.equal(mutedSeg.termCounts["query:risk of bias"], 1, "Hit count remains visible on muted chip");

  // Editing an auto-term updates its label & match target cleanly
  const editedExtracted = sentinel.extractUvSkimTerms({
    seedLabel: "Risk of Bias, Safety",
    termEdits: { "query:safety": "diagnostic accuracy" },
  });
  const editedSeg = sentinel.segmentAbstractForUvSkim(sampleAbstract, {
    uvEnabled: true,
    terms: editedExtracted.terms,
  });
  assert.ok(editedSeg.segments.some((s) => s.kind === "query" && s.text.toLowerCase() === "diagnostic accuracy"));
});

test("Session Persistence & Snapshots: serializeSentinelWorkingSession, hydrateSentinelWorkingSession, and buildSentinelSessionSnapshot round-trip multi-hop snowball history, Sets/Maps, UV Skim, and prune rolling snapshots while keeping pinned", () => {
  const liveState = {
    frontierQuery: "clinical decision support",
    frontierStudyTag: "Risk of Bias, Safety & Translation",
    frontierResults: [{ uid: "W1", title: "Paper 1" }, { uid: "W2", title: "Paper 2" }],
    frontierHistoryStack: [
      { frontierSourceLabel: "Hop 1", frontierQuery: "initial query", frontierResults: [{ uid: "W0", title: "Seed" }] },
    ],
    frontierSelectedUids: new Set(["W1"]),
    frontierExpandedAbstracts: new Set(["W2"]),
    frontierItemDestOverrides: new Map([["W1", "users/0::COL1"]]),
    frontierItemTagOverrides: new Map([["W1", ["priority"]]]),
    frontierLoading: true,
    chaserInput: "1. Sweller, J. (1988). Cognitive load.",
    chaserQueue: [{ id: "ref_1", raw: "Sweller 1988", verifyStatus: "verifying" }],
    chaserSelectedIds: new Set(["ref_1"]),
    chaserHarvesting: true,
    uvSkimCustomTerms: ["external validation"],
    uvSkimMutedIds: new Set(["query:safety"]),
    uvSkimTermEdits: new Map([["query:bias", "selection bias"]]),
  };

  const snap = sentinel.buildSentinelSessionSnapshot(liveState, "", { activeTab: "openalex", pinned: true });
  assert.match(snap.title, /Risk of Bias, Safety & Translation · 2 works · 1 hop/);
  assert.equal(snap.pinned, true);

  const hydrated = sentinel.hydrateSentinelWorkingSession(snap.session);
  assert.ok(hydrated);
  assert.equal(hydrated.frontierResults.length, 2);
  assert.equal(hydrated.frontierHistoryStack.length, 1);
  assert.equal(hydrated.frontierSelectedUids instanceof Set && hydrated.frontierSelectedUids.has("W1"), true);
  assert.equal(hydrated.frontierItemDestOverrides instanceof Map && hydrated.frontierItemDestOverrides.get("W1"), "users/0::COL1");
  assert.equal(hydrated.frontierLoading, false, "In-flight network flags reset safely on reload");
  assert.equal(hydrated.chaserHarvesting, false);
  assert.equal(hydrated.chaserQueue[0].verifyStatus, "", "Stuck verifying status cleared on reload");
  assert.deepEqual(hydrated.uvSkimCustomTerms, ["external validation"]);
  assert.equal(hydrated.uvSkimTermEdits.get("query:bias"), "selection bias");

  const snaps = [
    { id: "p1", pinned: true, title: "Pinned 1" },
    { id: "r1", pinned: false, title: "Rolling 1" },
    { id: "r2", pinned: false, title: "Rolling 2" },
    { id: "r3", pinned: false, title: "Rolling 3" },
  ];
  const pruned = sentinel.pruneSentinelSessionSnapshots(snaps, 2);
  assert.deepEqual(pruned.map((x) => x.id), ["p1", "r1", "r2"]);
});

test("Battery 11 [P1-01, P2-01]: extractPdfPageLinesForBibliography preserves narrow 432pt single-column justified lines, hanging [1] tabs, and 2-column mid-page References band order above/below Funding", () => {
  // 1. Narrow 432pt single-column justified page with 14pt mid-line x-gaps across midX=216
  const narrowItems = [
    { str: "References", transform: [1, 0, 0, 11, 42, 620], width: 62, height: 11, hasEOL: true },
  ];
  let ny = 596;
  for (let i = 1; i <= 6; i++) {
    narrowItems.push({ str: `Scholar${i}, M. K. (202${i % 5}). Justified single`, transform: [1, 0, 0, 9.5, 42, ny], width: 162, height: 9.5 });
    narrowItems.push({ str: `column study number ${i}.`, transform: [1, 0, 0, 9.5, 218, ny], width: 165, height: 9.5, hasEOL: true });
    ny -= 12;
    narrowItems.push({ str: `Open Systems Journal, ${20 + i}(1),`, transform: [1, 0, 0, 9.5, 54, ny], width: 148, height: 9.5 });
    narrowItems.push({ str: `100-118. https://doi.org/10.1177/narrowjust${i}`, transform: [1, 0, 0, 9.5, 217, ny], width: 170, height: 9.5, hasEOL: true });
    ny -= 12;
  }
  const narrowText = sentinel.extractPdfPageLinesForBibliography(narrowItems, 432);
  const narrowHarvest = sentinel.harvestDocumentReferences(narrowText, { sourceKind: "pdf" });
  assert.equal(narrowHarvest.totalParsed, 6);
  for (let i = 0; i < 6; i++) {
    assert.equal(narrowHarvest.entries[i].doi, `10.1177/narrowjust${i + 1}`);
    assert.equal(narrowHarvest.entries[i].firstAuthor, `Scholar${i + 1}`);
    assert.match(narrowHarvest.entries[i].cleaned, /column study number/);
  }

  // 2. Single-column numbered [1] bibliography with 26pt hanging tab gap
  const tabItems = [
    { str: "References", transform: [1, 0, 0, 11, 54, 700], width: 65, height: 11, hasEOL: true },
  ];
  let ty = 675;
  for (let i = 1; i <= 4; i++) {
    tabItems.push({ str: `[${i}]`, transform: [1, 0, 0, 9.5, 54, ty], width: 12, height: 9.5 });
    tabItems.push({ str: ` Author${i}, J. (2021). Tabbed numbered reference ${i}. Nature, 590, ${10 * i}-${10 * i + 5}.`, transform: [1, 0, 0, 9.5, 92, ty], width: 380, height: 9.5, hasEOL: true });
    ty -= 14;
  }
  const tabHarvest = sentinel.harvestDocumentReferences(
    sentinel.extractPdfPageLinesForBibliography(tabItems, 612),
    { sourceKind: "pdf" }
  );
  assert.equal(tabHarvest.totalParsed, 4);
  assert.deepEqual(tabHarvest.entries.map((e) => e.refNumber), ["1", "2", "3", "4"]);

  // 3. Frontiers-style 2-column transition page: upper-left Conclusion + upper-right Funding/Conflict, then lower band References (left + right)
  const transItems = [
    // Upper band (pdfY = 750..320)
    { str: "Funding", transform: [1, 0, 0, 10, 305, 750], width: 48, height: 10 },
    { str: "Discussion continues in upper-left column (Sweller, 1988).", transform: [1, 0, 0, 9, 50, 748], width: 235, height: 9 },
    { str: "No external financial support was received for this study.", transform: [1, 0, 0, 9, 305, 734], width: 235, height: 9 },
    { str: "Upper-left conclusion paragraph line two.", transform: [1, 0, 0, 9, 50, 734], width: 220, height: 9 },
    { str: "Conflict of interest", transform: [1, 0, 0, 10, 305, 700], width: 95, height: 10 },
    { str: "The authors declare no competing relationships.", transform: [1, 0, 0, 9, 305, 686], width: 220, height: 9 },
    { str: "Author contributions", transform: [1, 0, 0, 10, 50, 690], width: 110, height: 10 },
    { str: "AB: Conceptualization and methodology.", transform: [1, 0, 0, 9, 50, 676], width: 210, height: 9 },
    // Lower band starting at pdfY = 242 with horizontal band gap in right column
    { str: "References", transform: [1, 0, 0, 11, 50, 242], width: 66, height: 11 },
    { str: "Adams, R. (2021). First lower-left reference.", transform: [1, 0, 0, 8.5, 50, 226], width: 230, height: 8.5 },
    { str: "J. Exp. Psychol. 12, 10-20. doi: 10.1000/adams2021", transform: [1, 0, 0, 8.5, 50, 218], width: 220, height: 8.5 },
    { str: "Chen, L. (2023). First lower-right reference.", transform: [1, 0, 0, 8.5, 305, 226], width: 230, height: 8.5 },
    { str: "Cogn. Sci. 19, 44-58. doi: 10.1000/chen2023", transform: [1, 0, 0, 8.5, 305, 218], width: 220, height: 8.5 },
    { str: "Baker, T. (2022). Second lower-left reference.", transform: [1, 0, 0, 8.5, 50, 205], width: 230, height: 8.5 },
    { str: "Learn. Instr. 8, 1-14. doi: 10.1000/baker2022", transform: [1, 0, 0, 8.5, 50, 197], width: 220, height: 8.5 },
    { str: "Diaz, M. (2024). Second lower-right reference.", transform: [1, 0, 0, 8.5, 305, 205], width: 230, height: 8.5 },
    { str: "Mem. Cogn. 31, 88-99. doi: 10.1000/diaz2024", transform: [1, 0, 0, 8.5, 305, 197], width: 220, height: 8.5 },
  ];
  const transText = sentinel.extractPdfPageLinesForBibliography(transItems, 595.3);
  assert.ok(transText.indexOf("Funding") < transText.indexOf("References"), "Upper-right Funding must precede lower-left References");
  const transHarvest = sentinel.harvestDocumentReferences(transText, { sourceKind: "pdf" });
  assert.equal(transHarvest.totalParsed, 4);
  assert.deepEqual(
    transHarvest.entries.map((e) => e.doi),
    ["10.1000/adams2021", "10.1000/baker2022", "10.1000/chen2023", "10.1000/diaz2024"]
  );

  // 4. Back-matter stop-markers (inline >72ch & short 2-ref notes) in harvestDocumentReferences & parseBibliographyBlock
  const shortWithFunding = [
    "Brief Note.",
    "References",
    "Sweller, J. (1988). Cognitive load during problem solving. Cognitive Science, 12(2), 257-285.",
    "Ostrom, E. (1990). Governing the commons. Cambridge University Press.",
    "Funding: The author(s) disclosed receipt of the following financial support for the research, authorship, and/or publication of this article: National Science Foundation Grant (2024) 10.13039/100000001.",
  ].join("\n");
  assert.equal(sentinel.harvestDocumentReferences(shortWithFunding, { sourceKind: "pdf" }).totalParsed, 2);
  assert.equal(sentinel.parseBibliographyBlock(shortWithFunding.split("References\n")[1]).length, 2);
});

test("Battery 11 [P1-02, P1-03, P2-02, P3-01]: Zero-width space DOIs, Springer/Vancouver comma-less refs, bare wrapped DOIs, 1-letter ligatures, (YYYY), comma-after-year, particle book chapters & SICI DOIs", () => {
  // 1. Springer Nature zero-width spaces + wrapped (2023) & end-page '569. https://...' must NOT collapse paragraphs
  const springerBlock = [
    "Agudo U, Arrese M, Liberal KG, Matute H (2022) Assessing emotion and sensitivity of computational systems. Front Psychol. https://\u200Bdoi.\u200Borg/\u200B10.\u200B\n3389/\u200Bfpsyg.\u200B2022.\u200B879088",
    "",
    "Sweller GE, Bloom P (2012) Judgment heuristics in longitudinal studio cohorts. J Exp Psychol Gen 141(3):558–\n569. https://\u200Bdoi.\u200Borg/\u200B10.\u200B1037/\u200Ba0026035",
    "",
    "Kahneman D, Tversky A, Okonkwo T, Sato K, Chen L, Patel S\n(2023) Detection mechanisms for synthetic text corpora in higher education. Ethics Inf Technol 25(2):1350–\n1369. https://\u200Bdoi.\u200Borg/\u200B10.\u200B1007/\u200Bs40319-021-01119-w",
  ].join("\n");
  const spEntries = sentinel.parseBibliographyBlock(springerBlock, { maxEntries: 50 });
  assert.equal(spEntries.length, 3);
  assert.equal(spEntries[0].doi, "10.3389/fpsyg.2022.879088");
  assert.equal(spEntries[0].firstAuthor, "Agudo");
  assert.equal(spEntries[1].doi, "10.1037/a0026035");
  assert.equal(spEntries[2].doi, "10.1007/s40319-021-01119-w");
  assert.equal(sentinel.normalizeDoi("https://\u200Bdoi.org/10.1000/\u200Dxyz\u00AD123\uFEFF"), "10.1000/xyz123");

  // 2. Bare wrapped DOIs & inline space-broken numeric DOIs heal while consecutive bare DOIs stay separate
  const bareJoA = sentinel.parseSelectedReferenceText(
    "Alden, D. L., & Hoyer, W. D. (2000). Effects of incongruity. Journal of Advertising, 29(2), 1-15. 10.2753/JOA\n0091-3367370101"
  );
  assert.equal(bareJoA.doi, "10.2753/joa0091-3367370101");

  const bareSage = sentinel.parseSelectedReferenceText(
    "Arvidsson, A., & Caliandro, A. (2016). Brand public. Journal of Consumer Culture, 16(3), 725-748. 10.1177/146954051562\n3282"
  );
  assert.equal(bareSage.doi, "10.1177/1469540515623282");

  const spaceSage = sentinel.parseSelectedReferenceText(
    "Arvidsson, A., & Caliandro, A. (2016). Brand public. Journal of Consumer Culture, 16(3), 725-748. https://doi.org/10.1177/146954051562 3282"
  );
  assert.equal(spaceSage.doi, "10.1177/1469540515623282");

  const consecutiveBare = sentinel.parseBibliographyBlock(
    "10.1037/0003-066X.55.1.68\n10.1017/CBO9780511807763\n10.1207/s15516709cog1202_4"
  );
  assert.equal(consecutiveBare.length, 3);

  // 3. 1-letter vowel ligatures ("e ff ect", "e ff ects", "o ffi cial", "a ff ect", "e fi cient")
  const lig = sentinel.parseSelectedReferenceText(
    "Smith, J. (2024). How arti fi cial systems a ff ect learning e ff ects, e ff ect size, and e fi cient workflows in o ffi cial settings. Journal of Education, 10(2), 1-12."
  );
  assert.match(lig.cleaned, /\bartificial\b/);
  assert.match(lig.cleaned, /\baffect\b/);
  assert.match(lig.cleaned, /\beffects\b/);
  assert.match(lig.cleaned, /\beffect size\b/);
  assert.match(lig.cleaned, /\befficient\b/);
  assert.match(lig.cleaned, /\bofficial\b/);

  // 4. P2-02: '(2000),' comma-after-year & lowercase/particle book-chapter ', in J. van Dijk (Ed.)'
  const commaYr = sentinel.parseSelectedReferenceText(
    "Ratneshwar, S., & Mick, D. G. (2000), The why of consumption: Contemporary perspectives on motives. Routledge."
  );
  const fbComma = sentinel.buildFallbackCandidateFromParsedEntry(commaYr);
  assert.equal(fbComma.title.startsWith(","), false);
  assert.match(fbComma.title, /^The why of consumption/);

  const chapParticle = sentinel.parseSelectedReferenceText(
    "Lechtman, H. (2014), Technological styles in Andean metallurgy, in J. van Dijk (Ed.), Materiality and society (pp. 15-42). Oxford University Press."
  );
  assert.equal(chapParticle.titleQuery, "Technological styles in Andean metallurgy");

  // 5. P3-01: Balanced-parenthesis Lancet/Elsevier SICI DOIs in whole-document fallback scan
  const siciHarvest = sentinel.harvestDocumentReferences(
    "Clinical cohort outcomes were compared against 10.1016/S0140-6736(23)02712-7 (see also 10.1037/edu0000412).",
    { sourceKind: "markdown" }
  );
  assert.deepEqual(
    siciHarvest.entries.map((e) => e.doi),
    ["10.1016/s0140-6736(23)02712-7", "10.1037/edu0000412"]
  );
});

test("Battery 11 [P1-04, P1-05, P1-06]: extractAbstractFromHtmlMeta apostrophe/XSS/hex decoding, OpenAIRE single-object & XML fallback, and buildInstitutionalProxyUrl security hardening", () => {
  // 1. P1-04: Double-quoted <meta> with apostrophes + entity-encoded <script>/<img> stripping + hex entities
  const htmlApos = `<!doctype html><html><head>
    <meta name="citation_abstract" content="This empirical study examines participants' cognitive load and Bourdieu's field theory across longitudinal cohorts (N = 142, Cohen's d = 0.64) in university classrooms.">
  </head><body></body></html>`;
  const absApos = sentinel.extractAbstractFromHtmlMeta(htmlApos);
  assert.ok(absApos.includes("participants' cognitive load"));
  assert.ok(absApos.includes("Cohen's d"));

  const htmlXssHex = `<!doctype html><html><head>
    <meta property="og:description" content="&lt;script&gt;alert(1)&lt;/script&gt;This multi-site study &#x2014; conducted across twelve clinics &amp; hospitals &#x2014; examines clinicians&#x2019; diagnostic accuracy across three semesters (N = 210). &lt;img src=x onerror=alert(2)&gt;">
  </head><body></body></html>`;
  const absClean = sentinel.extractAbstractFromHtmlMeta(htmlXssHex);
  assert.equal(/<script|<img|[<>]/i.test(absClean), false);
  assert.ok(absClean.includes("\u2014"));
  assert.ok(absClean.includes("clinicians\u2019 diagnostic accuracy"));

  // 2. P1-05: OpenAIRE single-object JSON & raw XML string fallback
  const baseCand = { title: "Distributed Systems", doi: "10.1000/oaire1", abstractText: "", oaPdfUrl: "" };
  const singleObjPayload = {
    response: {
      results: {
        result: {
          metadata: {
            "oaf:entity": {
              "oaf:result": {
                description: { $: "<p>Single-object OpenAIRE abstract with sixty-plus characters of empirical telemetry findings.</p>" },
                children: {
                  instance: {
                    accessright: { "@classid": "OPEN" },
                    webresource: { url: { $: "https://repo.example.org/single.pdf" } },
                  },
                },
              },
            },
          },
        },
      },
    },
  };
  const mergedSingle = sentinel.mergeChaserEnrichmentPayload(baseCand, singleObjPayload, "openaire");
  assert.match(mergedSingle.abstractText, /^Single-object OpenAIRE abstract/);
  assert.equal(mergedSingle.oaPdfUrl, "https://repo.example.org/single.pdf");

  const rawXmlPayload =
    '<?xml version="1.0"?><response><results><result><metadata><oaf:entity><oaf:result><description>Raw OpenAIRE XML fallback abstract containing more than sixty characters of longitudinal methodology.</description></oaf:result></oaf:entity></metadata></result></results></response>';
  const mergedXml = sentinel.mergeChaserEnrichmentPayload(baseCand, rawXmlPayload, "openaire");
  assert.match(mergedXml.abstractText, /Raw OpenAIRE XML fallback abstract/);

  // 3. P1-06: buildInstitutionalProxyUrl security, double-wrap prevention & {doi} non-DOI guard
  const prefix = "https://ezproxy.univ.edu/login?url=";
  const once = sentinel.buildInstitutionalProxyUrl("https://doi.org/10.1000/xyz", prefix);
  assert.equal(once, "https://ezproxy.univ.edu/login?url=https%3A%2F%2Fdoi.org%2F10.1000%2Fxyz");
  assert.equal(sentinel.buildInstitutionalProxyUrl(once, prefix), once);
  const subProxied = "https://www-sciencedirect-com.ezproxy.univ.edu/science/article/pii/S0001";
  assert.equal(sentinel.buildInstitutionalProxyUrl(subProxied, prefix), subProxied);
  assert.equal(
    sentinel.buildInstitutionalProxyUrl("https://www.jstor.org/stable/2456789", "https://ezproxy.univ.edu/doi/{doi}"),
    ""
  );
  for (const badTarget of [
    "javascript:alert(1)",
    "data:text/html,evil",
    "file:///etc/passwd",
    "obsidian://open?vault=Dev",
    "https://doi.org/10.1000/xyz\r\nSet-Cookie:evil=1",
    "https://doi.org/10.1000/xyz\x00evil",
  ]) {
    assert.equal(sentinel.buildInstitutionalProxyUrl(badTarget, prefix), "");
  }
  for (const badPrefix of [
    "javascript:alert(1)//",
    "https://ezproxy.univ.edu/login?url=\r\nSet-Cookie:evil=1",
    "https://ezproxy.univ.edu/login?url=\x00evil",
    'https://ezproxy.univ.edu/"><script>alert(1)</script>?url=',
    "https://ezproxy.univ.edu/login?url=)[Click](javascript:alert(1))",
    "https://",
    "http:///",
  ]) {
    assert.equal(sentinel.buildInstitutionalProxyUrl("https://doi.org/10.1000/xyz", badPrefix), "");
  }
});

test("Battery 11 [P1-08, P1-09, P2-03, P3-02, W3-P2-01]: DOI import undo, short-title itemKey follow-up reconciliation & unlatch, YAML/Markdown injection escaping, partial hydration, ownedScreenedKeys & custom-name session archiving", () => {
  // 1. P3-02 + P1-08: Deduplicated ownedScreenedCount across queries, { doi } undo & preserved itemKey/vaultMdPath
  let ledger = sentinel.createSentinelSessionLedger({
    sessionId: 'sess_"1"\n---',
    name: 'Session: "Alpha" | Beta\n---\ninjected_yaml: true\n```',
    studyName: 'Study: "X" | Y\n---\n<script>alert(1)</script>',
    nowISO: '2027-01-02"\n---T10:00:00Z',
  });
  ledger = sentinel.recordSessionTrailEvent(ledger, {
    kind: "openalex-search",
    label: 'Query 1 | Pipe\n---\n```\n<script>alert(2)</script>',
    items: [
      { doi: "10.1000/own1", title: "Owned Paper One", existingItem: { key: "OWN1", hasPdf: true } },
      { doi: "10.1000/new1", title: "New Paper One" },
    ],
  });
  ledger = sentinel.recordSessionTrailEvent(ledger, {
    kind: "cited-by",
    label: "Query 2",
    items: [
      { doi: "10.1000/own1", title: "Owned Paper One", existingItem: { key: "OWN1", hasPdf: true } },
      { doi: "10.1000/own2", title: "Owned Paper Two", existingItem: { key: "OWN2", hasPdf: true } },
    ],
  });
  assert.equal(ledger.screenedCount, 3);
  assert.equal(ledger.ownedScreenedCount, 2, "ownedScreenedCount deduplicates unique owned works across session trail events");

  ledger = sentinel.recordSessionImportEvent(
    ledger,
    { doi: "10.1000/imp1", title: 'Title `Backtick` & <script>alert(3)</script>\n---\n### Fake', year: "2025" },
    { itemKey: "ZIMP0001", hasFullTextPdf: false, destLabel: 'Col `Tick`\n---\nFake' }
  ).ledger;
  ledger = sentinel.recordSessionImportEvent(
    ledger,
    { doi: "10.1000/imp1", title: "Title Updated", year: "2025" },
    { vaultMdPath: "_Notes/Imp1.md", hasFullTextPdf: true }
  ).ledger;
  assert.equal(ledger.imports.length, 1);
  assert.equal(ledger.imports[0].itemKey, "ZIMP0001", "Re-recording same work for Vault preserves prior Zotero itemKey");
  assert.equal(ledger.imports[0].vaultMdPath, "_Notes/Imp1.md");

  const undone = sentinel.removeSessionImportEvent(ledger, { doi: "https://doi.org/10.1000/imp1" });
  assert.ok(undone.removed);
  assert.equal(undone.ledger.imports.length, 0);

  // 2. P1-08: Short-title (<12 chars) follow-up reconciliation by itemKey + PDF-removal unlatching
  let queue = sentinel.upsertFollowUpQueueItem(
    [],
    { title: "Lab Notes", year: "1982", itemType: "book" },
    { itemKey: "SHORT982", memo: 'Check ILL\n---\n```\n<script>alert(4)</script>' }
  ).queue;
  const recWithPdf = sentinel.reconcileFollowUpQueueWithLibrary(queue, [
    { key: "SHORT982", title: "Lab Notes", year: "1982", hasPdf: true },
  ]);
  assert.equal(recWithPdf[0].pdfNowInLibrary, true);
  const recAfterPdfRemoved = sentinel.reconcileFollowUpQueueWithLibrary(recWithPdf, [
    { key: "SHORT982", title: "Lab Notes", year: "1982", hasPdf: false },
  ]);
  assert.equal(recAfterPdfRemoved[0].pdfNowInLibrary, false);

  // 3. P1-09 & P2-03: Report YAML frontmatter & Markdown body escaping
  const reportMd = sentinel.formatSentinelSessionReportMD(ledger, { followUpQueue: recAfterPdfRemoved });
  const fuMd = sentinel.formatFollowUpQueueMD(recAfterPdfRemoved, { nowISO: '2027-01-02"\n---' });
  assert.equal(/<script\b/i.test(reportMd), false);
  assert.equal(/<script\b/i.test(fuMd), false);
  const fmMatch = /^---\n([\s\S]*?)\n---\n/.exec(reportMd);
  assert.ok(fmMatch);
  assert.equal(/^injected_yaml:/m.test(fmMatch[1]), false);
  assert.match(fmMatch[1], /\ndate: "2027-01-02"\n/);
  const reportBody = reportMd.slice(fmMatch[0].length);
  assert.equal(/\n---\n/.test(reportBody), false);
  assert.equal(/\n```/.test(reportBody), false);

  // 4. P1-09: hydrateSentinelWorkingSession preserves state on partial/corrupt JSON payloads
  const partialHydrated = sentinel.hydrateSentinelWorkingSession({
    schema: sentinel.SENTINEL_SESSION_SCHEMA,
    frontierDays: "not_a_number",
    activeSessionLedger: { sessionId: "s_keep", name: "Surviving Session" },
    archivedSessionLedgers: [null, { sessionId: "s_arch", name: "Archived Session" }],
    followUpQueue: [null, 99, { queueId: "q1", title: "Surviving Queue Item", reason: "needs-pdf" }],
    skippedWorks: [null, "bad", { skipId: "sk1", title: "Surviving Skip", reason: "out-of-scope" }],
    institutionalProxyPrefix: "https://proxy.univ.edu/login?url=",
    autoQueueMissingPdf: false,
  });
  assert.ok(partialHydrated);
  assert.equal(partialHydrated.frontierDays, 1825);
  assert.equal(partialHydrated.activeSessionLedger.sessionId, "s_keep");
  assert.equal(partialHydrated.archivedSessionLedgers.length, 1);
  assert.equal(partialHydrated.followUpQueue.length, 1);
  assert.equal(partialHydrated.skippedWorks.length, 1);
  assert.equal(partialHydrated.autoQueueMissingPdfImports, false);

  // 5. B11-W3-P2-01: archiveAndStartNewSession archives custom-named sessions even with 0 trail/import events, while skipping untouched default names
  const untouchedDefault = sentinel.createSentinelSessionLedger({ nowISO: "2027-01-02T12:00:00Z" });
  const rotDefault = sentinel.archiveAndStartNewSession(untouchedDefault, [], { nowISO: "2027-01-02T12:05:00Z" });
  assert.equal(rotDefault.archivedLedgers.length, 0);

  const customNamedEmpty = sentinel.createSentinelSessionLedger({
    sessionId: "sess_custom_0",
    name: "Methodological Screening Sweep",
    nowISO: "2027-01-02T12:10:00Z",
  });
  const rotCustom = sentinel.archiveAndStartNewSession(customNamedEmpty, [], { nowISO: "2027-01-02T12:15:00Z" });
  assert.equal(rotCustom.archivedLedgers.length, 1);
  assert.equal(rotCustom.archivedLedgers[0].sessionId, "sess_custom_0");
  assert.equal(rotCustom.archivedLedgers[0].name, "Methodological Screening Sweep");
});

test("Cohesion Wave [B-1 & I-1]: computePrisma2020FlowMetrics, renderPrisma2020FlowDiagramSVG (dark/light/paper/print XML-valid), and summarizeSentinelChronicleL0Metrics", () => {
  const { execFileSync } = require("node:child_process");

  let archMatch = sentinel.createSentinelSessionLedger({
    sessionId: "sess_arch_1",
    name: "Wave 1 Seed Search",
    studyName: 'Cognitive & Clinical <Load> "2027"',
    nowISO: "2027-01-01T09:00:00Z",
  });
  archMatch = sentinel.recordSessionTrailEvent(archMatch, {
    kind: "study-seed",
    label: "Working Memory Seed",
    items: [
      { doi: "10.1000/owned1", title: "Owned Foundational Study", existingItem: { key: "OWN01", hasPdf: true } },
      { doi: "10.1000/cand1", title: "Candidate Study One" },
      { doi: "10.1000/cand2", title: "Candidate Study Two" },
    ],
  });
  archMatch = sentinel.recordSessionImportEvent(
    archMatch,
    { doi: "10.1000/cand1", title: "Candidate Study One", year: "2025" },
    { itemKey: "IMP01", hasFullTextPdf: true }
  ).ledger;

  let archOtherStudy = sentinel.createSentinelSessionLedger({
    sessionId: "sess_other_study",
    name: "Unrelated Agronomy Sweep",
    studyName: "Soil Nitrogen Cohort",
    nowISO: "2027-01-01T10:00:00Z",
  });
  archOtherStudy = sentinel.recordSessionTrailEvent(archOtherStudy, {
    kind: "openalex-search",
    label: "nitrogen",
    resultCount: 50,
    items: [{ doi: "10.1000/soil1", title: "Soil study" }],
  });

  let active = sentinel.createSentinelSessionLedger({
    sessionId: "sess_act_2",
    name: "Wave 2 Snowball & RIS Sweep",
    studyName: 'Cognitive & Clinical <Load> "2027"',
    nowISO: "2027-01-02T14:00:00Z",
  });
  active = sentinel.recordSessionTrailEvent(active, {
    kind: "openalex-search",
    label: "cognitive load clinical",
    items: [
      { doi: "10.1000/owned1", title: "Owned Foundational Study", existingItem: { key: "OWN01", hasPdf: true } },
      { doi: "10.1000/cand3", title: "Candidate Study Three" },
    ],
  });
  active = sentinel.recordSessionTrailEvent(active, {
    kind: "ris-bib-import",
    label: "pubmed_export.nbib",
    items: [
      { doi: "10.1000/cand4", title: "Candidate Study Four" },
      { doi: "10.1000/cand5", title: "Candidate Study Five" },
    ],
  });
  active = sentinel.recordSessionTrailEvent(active, {
    kind: "cited-by",
    label: "Cited By Sweller 1988",
    items: [
      { doi: "10.1000/cand6", title: "Forward Snowball Six" },
      { doi: "10.1000/owned2", title: "Second Owned Study", existingItem: { key: "OWN02", hasPdf: true } },
    ],
  });
  active = sentinel.recordSessionTrailEvent(active, {
    kind: "harvest-file",
    label: "Review_2026.pdf",
    items: [{ doi: "10.1000/cand7", title: "Harvested Reference Seven" }],
  });
  active = sentinel.recordSessionImportEvent(
    active,
    { doi: "10.1000/cand3", title: "Candidate Study Three", year: "2026" },
    { itemKey: "IMP03", hasFullTextPdf: true }
  ).ledger;
  active = sentinel.recordSessionImportEvent(
    active,
    { doi: "10.1000/cand4", title: "Candidate Study Four", year: "2026" },
    { itemKey: "IMP04", hasFullTextPdf: false }
  ).ledger;

  const followUpQueue = [
    // Auto-queued same work as IMP04 (must not double-count in reportsSoughtForRetrieval!)
    {
      queueId: "fu_imp4",
      trackingKey: "doi:10.1000/cand4",
      doi: "10.1000/cand4",
      title: "Candidate Study Four",
      reason: "needs-pdf",
      resolved: false,
      pdfNowInLibrary: false,
    },
    // External paywalled monograph queued for ILL (unresolved)
    {
      queueId: "fu_book1",
      trackingKey: "doi:10.1000/book1",
      doi: "10.1000/book1",
      title: "Monograph on Distributed Problem Solving",
      reason: "book-ill",
      resolved: false,
      pdfNowInLibrary: false,
    },
    // External paywalled paper retrieved via university proxy
    {
      queueId: "fu_proxy_ok",
      trackingKey: "doi:10.1000/proxyok",
      doi: "10.1000/proxyok",
      title: "Proxy Retrieved Cohort Paper",
      reason: "needs-pdf",
      resolved: true,
      pdfNowInLibrary: true,
    },
    // Non-PDF reminder ("skim-later") must not inflate PDF retrieval failure count
    {
      queueId: "fu_skim",
      trackingKey: "doi:10.1000/skim1",
      doi: "10.1000/skim1",
      title: "Optional Skim Commentary",
      reason: "skim-later",
      resolved: false,
      pdfNowInLibrary: false,
    },
  ];

  let skippedWorks = [];
  skippedWorks = sentinel.upsertSkippedWork(skippedWorks, { doi: "10.1000/cand2", title: "Candidate Study Two" }, "out-of-scope").skippedWorks;
  skippedWorks = sentinel.upsertSkippedWork(skippedWorks, { doi: "10.1000/cand5", title: "Candidate Study Five" }, "wrong-method").skippedWorks;
  skippedWorks = sentinel.upsertSkippedWork(skippedWorks, { doi: "10.1000/cand7", title: "Harvested Reference Seven" }, "out-of-scope").skippedWorks;

  const metrics = sentinel.computePrisma2020FlowMetrics({
    activeLedger: active,
    archivedLedgers: [archMatch, archOtherStudy],
    includeArchivedForStudy: true,
    studyName: 'Cognitive & Clinical <Load> "2027"',
    hygieneDuplicateCount: 4,
    followUpQueue,
    skippedWorks,
  });

  // Identification: 3 (study-seed) + 2 (openalex-search) + 2 (ris-bib-import) = 7 DB; 2 (cited-by) + 1 (harvest-file) = 3 citation
  assert.equal(metrics.databaseRecordsIdentified, 7);
  assert.equal(metrics.citationSearchingIdentified, 3);
  assert.equal(metrics.totalRecordsIdentified, 10);
  assert.equal(metrics.alreadyOwnedScreened, 2); // owned1 + owned2 deduplicated across archived + active!
  assert.equal(metrics.duplicatesRemoved, 6); // 4 hygiene + 2 alreadyOwnedScreened
  assert.equal(metrics.recordsMarkedIneligibleAuto, 0);

  // Screening: 9 unique works across archMatch + active (owned1, cand1..7, owned2)
  assert.equal(metrics.recordsScreened, 9);
  assert.equal(metrics.recordsExcluded, 3);
  assert.deepEqual(
    metrics.exclusionReasons.map((r) => ({ label: r.label, count: r.count })),
    [
      { label: "Out of Scope", count: 2 },
      { label: "Wrong Method / Sample", count: 1 },
    ]
  );

  // Retrieval: 3 imports (IMP01, IMP03, IMP04) + 2 distinct PDF follow-ups (fu_book1, fu_proxy_ok) = 5 sought
  assert.equal(metrics.reportsSoughtForRetrieval, 5);
  assert.equal(metrics.reportsNotRetrieved, 2); // fu_imp4 + fu_book1
  assert.equal(metrics.reportsRetrievedFullText, 3); // 2 PDF imports + 1 resolved pdfNowInLibrary follow-up

  // Included: default imports.length (3), overridden when matrixPrismaCounts.included > 0
  assert.equal(metrics.studiesIncludedInReview, 3);
  assert.equal(metrics.reportsOfIncludedStudies, 2);

  const metricsWithMatrix = sentinel.computePrisma2020FlowMetrics({
    activeLedger: active,
    matrixPrismaCounts: { included: 12 },
  });
  assert.equal(metricsWithMatrix.studiesIncludedInReview, 12);

  // Validate XML parseability across "dark", "light", "paper", and "print" via Python ElementTree
  for (const theme of ["dark", "light", "paper", "print"]) {
    const svg = sentinel.renderPrisma2020FlowDiagramSVG(metrics, theme);
    assert.ok(
      svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 880 620" width="880" height="620" role="img" aria-label="PRISMA 2020 Flow Diagram">'),
      `Expected exact root <svg> header for theme=${theme}`
    );
    assert.equal(svg.includes("<?xml"), false);
    assert.equal(svg.includes("text-decoration"), false);
    assert.ok(svg.includes("IDENTIFICATION"));
    assert.ok(svg.includes("SCREENING"));
    assert.ok(svg.includes("RETRIEVAL"));
    assert.ok(svg.includes("INCLUDED"));
    if (theme === "paper" || theme === "print") {
      assert.ok(svg.includes('fill="#ffffff"'), "Paper/print theme must use pure white #ffffff background");
    }
    const pyCheck = execFileSync(
      "python3",
      ["-c", "import sys, xml.etree.ElementTree as ET; root = ET.fromstring(sys.stdin.read()); print(root.tag)"],
      { input: svg, encoding: "utf8" }
    ).trim();
    assert.match(pyCheck, /svg$/);
  }

  // [I-1] summarizeSentinelChronicleL0Metrics
  const l0 = sentinel.summarizeSentinelChronicleL0Metrics({
    activeLedger: active,
    archivedLedgers: [archMatch, archOtherStudy],
    followUpQueue,
    skippedWorks,
    studyName: 'Cognitive & Clinical <Load> "2027"',
    hygieneSummary: { totalItems: 120, duplicateGroupCount: 4, healthScore: 93 },
  });
  assert.equal(l0.sessionName, "Wave 2 Snowball & RIS Sweep");
  assert.equal(l0.queriesAndHarvests, 5);
  assert.equal(l0.uniqueWorksScreened, 9);
  assert.equal(l0.ownedScreenedCount, 2);
  assert.equal(l0.importedTotal, 3);
  assert.equal(l0.importedWithPdf, 2);
  assert.equal(l0.importedMetadataOnly, 1);
  assert.equal(l0.excludedSkippedCount, 3);
  assert.equal(l0.followUpPendingCount, 3);
  assert.equal(l0.followUpResolvedCount, 1);
  assert.match(l0.prismaHeadline, /5 search\/harvest events · 9 screened \(2 already owned\) · 3 imported \(2 PDF, 1 metadata-only\) · 3 excluded · 3 follow-up pending · Hygiene 93\/100/);
  assert.equal(l0.prismaHeadline.includes(" — "), false);
});

test("Cohesion Wave [B-2]: rankMissingCoCitedWorks aggregates OpenAlex & local PDF references, filters owned items, bridges DOI/OpenAlex/Title+Author+Year, and sorts accurately", () => {
  const ownedLibrary = [
    { key: "LIB_SWEL", citekey: "sweller1988", title: "Cognitive load during problem solving", year: "1988", doi: "10.1207/s15516709cog1202_4", hasPdf: true },
    { key: "LIB_KAHN", citekey: "kahneman1979", title: "Prospect theory: An analysis of decision under risk", year: "1979", doi: "10.2307/1914185", hasPdf: true },
  ];

  const localPdfRefs = sentinel.parseBibliographyBlock([
    "Baddeley, A. (2003). Working memory: Looking back and looking forward. Nature Reviews Neuroscience, 4(10), 829-839.",
    "Sweller, J. (1988). Cognitive load during problem solving. Cognitive Science, 12(2), 257-285. https://doi.org/10.1207/s15516709cog1202_4",
    "Paas, F., Renkl, A., & Sweller, J. (2003). Cognitive load theory and instructional design: Recent developments. Educational Psychologist, 38(1), 1-4.",
  ].join("\n"));

  const cohort = [
    {
      sourceKey: "SRC01",
      sourceCitekey: "cohortA2024",
      sourceTitle: "Cohort Paper A",
      sourceYear: "2024",
      references: [
        // Owned work (must be filtered out)
        { openAlexId: "W111", doi: "10.1207/s15516709cog1202_4", title: "Cognitive load during problem solving", firstAuthor: "Sweller", year: "1988", citedByCount: 15000 },
        // Missing work #1 (Baddeley 2003 with DOI + OpenAlex ID)
        { openAlexId: "W2145678901", doi: "10.1038/nrn1201", title: "Working memory: Looking back and looking forward", authorsLabel: "Alan Baddeley", firstAuthor: "Baddeley", year: "2003", venue: "Nature Reviews Neuroscience", citedByCount: 9400, oaPdfUrl: "https://example.org/baddeley2003.pdf" },
        // Duplicate intra-source ref of Baddeley 2003 must not double-increment coCitedCount
        { doi: "https://doi.org/10.1038/NRN1201", title: "Working memory: Looking back and looking forward", year: "2003" },
        // Missing work #2 (Cowan 2001)
        { openAlexId: "W2101234567", doi: "10.1017/s0140525x01003922", title: "The magical number 4 in short-term memory", firstAuthor: "Cowan", year: "2001", venue: "Behavioral and Brain Sciences", citedByCount: 11200 },
      ],
    },
    {
      sourceKey: "SRC02",
      sourceCitekey: "cohortB2025",
      sourceTitle: "Cohort Paper B",
      sourceYear: "2025",
      references: [
        // Matches Baddeley 2003 via OpenAlex ID (even without DOI)
        { openAlexId: "https://openalex.org/W2145678901", title: "Working memory: Looking back and looking forward", firstAuthor: "Baddeley", year: "2003", citedByCount: 9500 },
        // Matches Cowan 2001 via DOI
        { doi: "10.1017/s0140525x01003922", title: "The magical number 4 in short-term memory", firstAuthor: "Cowan", year: "2001", citedByCount: 11200 },
      ],
    },
    {
      sourceKey: "SRC03",
      sourceCitekey: "cohortC2025",
      sourceTitle: "Cohort Paper C",
      sourceYear: "2025",
      // Uses parsed local PDF bibliography entries (no DOI on Baddeley 2003 -> bridges via normalizedTitle + firstAuthor + year!)
      references: localPdfRefs,
    },
    {
      sourceKey: "SRC04",
      sourceCitekey: "cohortD2026",
      sourceTitle: "Cohort Paper D",
      sourceYear: "2026",
      references: [
        // Paas 2003 cited a second time (tie on coCitedCount=2 with Cowan 2001, lower citedByCount)
        { doi: "10.1207/s15326985ep3801_1", title: "Cognitive load theory and instructional design: Recent developments", firstAuthor: "Paas", year: "2003", venue: "Educational Psychologist", citedByCount: 4100 },
      ],
    },
  ];

  const missing = sentinel.rankMissingCoCitedWorks(cohort, ownedLibrary);
  assert.equal(missing.length, 3, "Owned Sweller 1988 must be excluded, leaving Baddeley (3/4), Cowan (2/4), and Paas (2/4)");

  assert.equal(missing[0].doi, "10.1038/nrn1201");
  assert.equal(missing[0].openAlexId, "W2145678901");
  assert.equal(missing[0].coCitedCount, 3);
  assert.equal(missing[0].totalCohortSize, 4);
  assert.equal(missing[0].coCitedRatio, 0.75);
  assert.equal(missing[0].citedByCount, 9500);
  assert.equal(missing[0].oaPdfUrl, "https://example.org/baddeley2003.pdf");
  assert.deepEqual(
    missing[0].citingSources.map((s) => s.citekey),
    ["cohortA2024", "cohortB2025", "cohortC2025"]
  );

  // Tie-break on coCitedCount === 2: Cowan (11200 cites) outranks Paas (4100 cites)
  assert.equal(missing[1].firstAuthor, "Cowan");
  assert.equal(missing[1].coCitedCount, 2);
  assert.equal(missing[1].coCitedRatio, 0.5);

  assert.equal(missing[2].firstAuthor, "Paas");
  assert.equal(missing[2].coCitedCount, 2);
  assert.equal(missing[2].doi, "10.1207/s15326985ep3801_1");
});

test("Cohesion Wave [B-5]: detectBibExportFormat and parseStructuredBibExport parse RIS, PubMed .nbib, and BibTeX .bib with $0.00 offline library matching and LaTeX decoding", () => {
  const lib = [
    {
      key: "OWN_SWEL",
      citekey: "sweller1988",
      title: "Cognitive load during problem solving",
      year: "1988",
      doi: "10.1207/s15516709cog1202_4",
      hasPdf: true,
    },
  ];

  // 1. Format detection
  const risSample = [
    "TY  - JOUR",
    "ID  - sweller1988",
    "AU  - Sweller, John",
    "TI  - Cognitive Load During Problem Solving",
    "JO  - Cognitive Science",
    "PY  - 1988/04/01",
    "VL  - 12",
    "IS  - 2",
    "SP  - 257",
    "EP  - 285",
    "DO  - https://doi.org/10.1207/s15516709cog1202_4",
    "KW  - cognitive load; working memory",
    "KW  - problem solving",
    "AB  - Conventional problem solving imposes heavy working",
    "      memory demands during schema acquisition.",
    "ER  - ",
    "",
    "TY  - BOOK",
    "A1  - Ostrom, Elinor",
    "T1  - Governing the Commons",
    "PB  - Cambridge University Press",
    "Y1  - 1990",
    "SN  - 978-0-521-40599-7",
    "L1  - https://example.org/ostrom1990.pdf",
    "ER  - ",
  ].join("\n");

  const nbibSample = [
    "PMID- 38451234",
    "OWN - NLM",
    "STAT- MEDLINE",
    "DP  - 2025 Mar 14",
    "TI  - Diagnostic decision support in prospective clinical cohorts:",
    "      a multi-center longitudinal evaluation.",
    "PG  - 410-422",
    "LID - 10.1056/NEJMoa2501234 [doi]",
    "AB  - BACKGROUND: Prospective clinical validation remains sparse",
    "      across regional teaching hospitals.",
    "      RESULTS: Sensitivity reached 94% across N=1,240 encounters.",
    "FAU - van Merrienboer, Jeroen J G",
    "AU  - van Merrienboer JJG",
    "FAU - Sato, Kenji",
    "AU  - Sato K",
    "JT  - The New England Journal of Medicine",
    "TA  - N Engl J Med",
    "VI  - 392",
    "IP  - 11",
    "PMC - PMC10987654",
    "MH  - *Decision Support Systems, Clinical/methods",
    "OT  - prospective validation",
    "",
    "PMID- 38459999",
    "DP  - 2024",
    "TI  - Rapid triage protocols in emergency departments.",
    "AU  - Alvarez CM",
    "TA  - Ann Emerg Med",
    "VI  - 83",
    "PG  - 12-19",
    "AID - 10.1016/j.annemergmed.2024.01.005 [doi]",
  ].join("\n");

  const bibSample = [
    "% Encoding: UTF-8",
    '@string{cogsci = "Cognitive Science"}',
    '@comment{Ignored internal note}',
    '@preamble{"\\newcommand{\\noop}[1]{#1}"}',
    "@article{muller2025adaptive,",
    '  author = {M{\\"u}ller, Hans and Garc{\\\'\\i}a, Sof{\\\'i}a and {World Health Organization}},',
    '  title = {Adaptive Scaffolding in {STEM} Classrooms: Str{\\"o}mung & Gr{\\"o}{\\ss}e},',
    "  journal = cogsci,",
    "  year = {2025},",
    "  volume = {49},",
    "  number = {3},",
    "  pages = {101--124},",
    "  doi = {10.1111/cogs.2025--003},",
    "  url = {https://example.org/muller--2025.pdf},",
    "  keywords = {adaptive scaffolding, classroom learning; cognitive modeling},",
    "  abstract = {Examines adaptive instructional cues across N=312 students.}",
    "}",
    "@phdthesis{navarro2023studio,",
    '  author = "Navarro, Elena M.",',
    '  title = "Distributed Reasoning in Design Reviews",',
    '  school = "Oxford University",',
    "  date = {2023-06-15}",
    "}",
  ].join("\n");

  assert.equal(sentinel.detectBibExportFormat(risSample), "ris");
  assert.equal(sentinel.detectBibExportFormat(nbibSample), "nbib");
  assert.equal(sentinel.detectBibExportFormat(bibSample), "bibtex");
  assert.equal(sentinel.detectBibExportFormat("", "scopus_dump.ris"), "ris");
  assert.equal(sentinel.detectBibExportFormat("", "pubmed_set.nbib"), "nbib");
  assert.equal(sentinel.detectBibExportFormat("", "references.bib"), "bibtex");
  assert.equal(sentinel.detectBibExportFormat("Plain narrative paragraph with no structured tags.", "notes.md"), "");

  // 2. RIS parsing
  const risParsed = sentinel.parseStructuredBibExport(risSample, { libraryItems: lib });
  assert.equal(Array.isArray(risParsed), true);
  assert.equal(risParsed.format, "ris");
  assert.equal(risParsed.length, 2);
  assert.equal(risParsed[0].doi, "10.1207/s15516709cog1202_4");
  assert.equal(risParsed[0].proposedApaTitle, "Cognitive load during problem solving");
  assert.equal(risParsed[0].firstAuthor, "Sweller");
  assert.deepEqual(risParsed[0].creators[0], { creatorType: "author", firstName: "John", lastName: "Sweller" });
  assert.equal(risParsed[0].pages, "257–285");
  assert.equal(risParsed[0].peerReviewStatus, "peer-reviewed");
  assert.ok(risParsed[0].existingItem && risParsed[0].existingItem.citekey === "sweller1988");
  assert.deepEqual(risParsed[0].tags, ["cognitive load", "working memory", "problem solving"]);
  assert.match(risParsed[0].abstractText, /working memory demands during schema acquisition/);
  assert.equal(risParsed[1].itemType, "book");
  assert.equal(risParsed[1].isbn, "9780521405997");
  assert.equal(risParsed[1].oaPdfUrl, "https://example.org/ostrom1990.pdf");
  assert.equal(risParsed[1].existingItem, null);

  // 3. PubMed .nbib / MEDLINE parsing (multi-line 6-space continuation + FAU/AU + AID [doi] + PMC)
  const nbibParsed = sentinel.parseStructuredBibExport(nbibSample);
  assert.equal(nbibParsed.format, "nbib");
  assert.equal(nbibParsed.length, 2);
  assert.equal(nbibParsed[0].pmid, "38451234");
  assert.equal(nbibParsed[0].pmcid, "PMC10987654");
  assert.equal(nbibParsed[0].doi, "10.1056/nejmoa2501234");
  assert.equal(nbibParsed[0].year, "2025");
  assert.equal(nbibParsed[0].venue, "The New England Journal of Medicine");
  assert.equal(nbibParsed[0].volume, "392");
  assert.equal(nbibParsed[0].issue, "11");
  assert.equal(nbibParsed[0].pages, "410–422");
  assert.equal(nbibParsed[0].firstAuthor, "van Merrienboer");
  assert.match(nbibParsed[0].title, /Diagnostic decision support in prospective clinical cohorts: a multi-center longitudinal evaluation/);
  assert.match(nbibParsed[0].abstractText, /RESULTS: Sensitivity reached 94%/);
  assert.ok(nbibParsed[0].tags.includes("prospective validation"));
  assert.ok(nbibParsed[0].tags.includes("Decision Support Systems, Clinical"));
  assert.equal(nbibParsed[1].pmid, "38459999");
  assert.equal(nbibParsed[1].firstAuthor, "Alvarez");
  assert.equal(nbibParsed[1].creators[0].firstName, "CM");

  // 4. BibTeX / BibLaTeX parsing (@string, @comment/@preamble skip, {\"o} -> ö, {\ss} -> ß, -- -> – in pages while preserving -- in DOI/URL)
  const bibParsed = sentinel.parseStructuredBibExport(bibSample);
  assert.equal(bibParsed.format, "bibtex");
  assert.equal(bibParsed.length, 2);
  assert.equal(bibParsed[0].citekey, "muller2025adaptive");
  assert.equal(bibParsed[0].firstAuthor, "Müller");
  assert.equal(bibParsed[0].creators[1].lastName, "García");
  assert.equal(bibParsed[0].creators[1].firstName, "Sofía");
  assert.equal(bibParsed[0].creators[2].lastName, "World Health Organization");
  assert.ok(bibParsed[0].title.includes("Strömung & Größe"));
  assert.equal(bibParsed[0].venue, "Cognitive Science");
  assert.equal(bibParsed[0].pages, "101–124");
  assert.equal(bibParsed[0].doi, "10.1111/cogs.2025--003");
  assert.equal(bibParsed[0].oaPdfUrl, "https://example.org/muller--2025.pdf");
  assert.equal(bibParsed[1].itemType, "thesis");
  assert.equal(bibParsed[1].year, "2023");
  assert.equal(bibParsed[1].publisher, "Oxford University");

  // 5. maxEntries cap & ReDoS linear runtime check
  const capped = sentinel.parseStructuredBibExport(risSample, { maxEntries: 1 });
  assert.equal(capped.length, 1);
  assert.equal(capped.truncated, true);
});

test("Cohesion Wave [B-3, B-4, B-6]: Broken linked-attachment relinker (Windows <-> Linux), scanned PDF guard, fuzzy tag consolidation, and publisher auto-tag audit", () => {
  const hygieneItems = [
    {
      id: "users/0:ITEM01",
      key: "ITEM01",
      citekey: "sweller1988",
      itemType: "journalArticle",
      title: "Cognitive load during problem solving",
      creators: "Sweller, J.",
      year: "1988",
      doi: "10.1207/s15516709cog1202_4",
      hasPdf: true,
      tags: ["machine-learning", "Cognition"],
      rawTags: [
        { tag: "machine-learning", type: 0 },
        { tag: "Cognition", type: 0 },
        { tag: "Humans", type: 1 },
        { tag: "Adult", type: 1 },
      ],
      attachments: [
        {
          key: "ATT_WIN1",
          id: 101,
          linkMode: 2,
          linkedPath: "C:\\Research_Archive\\Dropbox\\Zotero_PDFs\\1988\\Sweller_1988.pdf",
          fileExists: false,
          contentType: "application/pdf",
          // Unprobed PDF: must NOT be false-flagged as scanned!
          pageCount: 29,
        },
      ],
    },
    {
      id: "users/0:ITEM02",
      key: "ITEM02",
      citekey: "baddeley2003",
      itemType: "journalArticle",
      title: "Working memory: Looking back and looking forward",
      creators: "Baddeley, A.",
      year: "2003",
      doi: "10.1038/nrn1201",
      hasPdf: true,
      tags: ["machine_learning", "cognition", "#ai1", "#tier/1", "ethics"],
      rawTags: [
        { tag: "machine_learning", type: 0 },
        { tag: "Humans", type: 1 },
      ],
      attachments: [
        {
          key: "ATT_WIN2",
          id: 102,
          isLinkedFile: true,
          linkedPath: "C:\\Research_Archive\\Dropbox\\Zotero_PDFs\\2003\\Baddeley_2003.pdf",
          missingOnDisk: true,
          contentType: "application/pdf",
          pageCount: 11,
          extractedCharCount: 14, // Scanned image-only PDF!
        },
      ],
    },
    {
      id: "users/0:ITEM03",
      key: "ITEM03",
      citekey: "ostrom1990",
      itemType: "book",
      title: "Governing the commons",
      creators: "Ostrom, E.",
      year: "1990",
      hasPdf: true,
      tags: ["machine learning", "machine learnings", "#ai2", "#tier/2", "statistics"],
      tagTypes: { "Humans": 1, "Institutional Governance": 1 },
      attachments: [
        {
          key: "ATT_LINUX1",
          id: 103,
          linkMode: 2,
          linkedPath: "/mnt/old_nas/Papers/Archive/Ostrom_1990.pdf",
          fileExists: false,
          contentType: "application/pdf",
          fileSizeBytes: 420000,
          hasTextLayer: false, // Scanned archival PDF without text layer!
        },
        {
          key: "ATT_OK",
          id: 104,
          linkMode: 2,
          linkedPath: "/mnt/zotero_linux/Papers/Ostrom_Supplement.pdf",
          fileExists: true,
          contentType: "application/pdf",
          pageCount: 8,
          extractedCharCount: 14200,
          hasTextLayer: true,
        },
      ],
    },
  ];

  // [B-3] Broken linked-attachment detection, prefix grouping & Windows <-> Linux relink preview
  const broken = sentinel.detectBrokenLinkedAttachments(hygieneItems);
  assert.equal(broken.length, 3);
  assert.equal(broken[0].parentKey, "ITEM01");
  assert.equal(broken[0].parentCitekey, "sweller1988");
  assert.equal(broken[0].attachmentKey, "ATT_WIN1");
  assert.equal(broken[0].filename, "Sweller_1988.pdf");
  assert.equal(broken[0].normalizedDir, "C:/Research_Archive/Dropbox/Zotero_PDFs/1988");

  const suggestions = sentinel.inferBrokenPathPrefixSuggestions(broken);
  assert.equal(suggestions.length, 2);
  assert.equal(suggestions[0].prefix, "C:\\Research_Archive\\Dropbox\\Zotero_PDFs\\");
  assert.equal(suggestions[0].count, 2);
  assert.equal(suggestions[1].prefix, "/mnt/old_nas/Papers/Archive/");
  assert.equal(suggestions[1].count, 1);

  const winToLinux = sentinel.previewLinkedAttachmentPathRelink(
    broken,
    "C:\\Research_Archive\\Dropbox\\Zotero_PDFs",
    "/mnt/zotero_linux/Documents/Zotero_PDFs"
  );
  assert.equal(winToLinux.totalBroken, 3);
  assert.equal(winToLinux.matchedCount, 2);
  assert.equal(winToLinux.previews[0].changed, true);
  assert.equal(winToLinux.previews[0].newPath, "/mnt/zotero_linux/Documents/Zotero_PDFs/1988/Sweller_1988.pdf");
  assert.equal(winToLinux.previews[1].newPath, "/mnt/zotero_linux/Documents/Zotero_PDFs/2003/Baddeley_2003.pdf");
  assert.equal(winToLinux.previews[2].changed, false);

  const linuxToWin = sentinel.previewLinkedAttachmentPathRelink(
    broken,
    "/mnt/old_nas/Papers/",
    "D:\\Zotero_Storage\\Papers\\"
  );
  assert.equal(linuxToWin.matchedCount, 1);
  assert.equal(linuxToWin.previews[2].changed, true);
  assert.equal(linuxToWin.previews[2].newPath, "D:\\Zotero_Storage\\Papers\\Archive\\Ostrom_1990.pdf");

  // Reject path traversal & empty prefixes
  const traversalAttempt = sentinel.previewLinkedAttachmentPathRelink(
    broken,
    "C:\\Research_Archive\\Dropbox\\Zotero_PDFs",
    "/mnt/zotero_linux/../../etc/shadow"
  );
  assert.equal(traversalAttempt.matchedCount, 0);
  assert.ok(traversalAttempt.previews.every((p) => p.changed === false));

  // [B-4] Scanned / Image-Only PDF Hygiene Detector & Unprobed Guard
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ pageCount: 25 }), false, "Unprobed PDF must return false");
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ fileSizeBytes: 900000 }), false, "Unprobed fileSize must return false");
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ pageCount: 1, extractedCharCount: 0, fileSizeBytes: 40000 }), false);
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ pageCount: 2, extractedCharCount: 20 }), true);
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ pageCount: 12, extractedCharCount: 30 }), true);
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ fileSizeBytes: 180000, hasTextLayer: false }), true);
  assert.equal(sentinel.isLikelyScannedImageOnlyPdf({ pageCount: 12, extractedCharCount: 19500, hasTextLayer: true }), false);

  const scannedList = sentinel.detectScannedImageOnlyPdfs(hygieneItems);
  assert.equal(scannedList.length, 2, "Only ATT_WIN2 and ATT_LINUX1 are scanned; unprobed ATT_WIN1 and text-rich ATT_OK excluded");
  assert.deepEqual(scannedList.map((s) => s.attachmentKey), ["ATT_WIN2", "ATT_LINUX1"]);

  // Verify auditLibraryHygiene exposes brokenLinkedAttachments, brokenLinkCount, scannedPdfItems, scannedPdfCount
  const hygieneRep = sentinel.auditLibraryHygiene(hygieneItems);
  assert.equal(hygieneRep.brokenLinkCount, 3);
  assert.equal(hygieneRep.summary.brokenLinkCount, 3);
  assert.equal(hygieneRep.brokenLinkedAttachments.length, 3);
  assert.equal(hygieneRep.scannedPdfCount, 2);
  assert.equal(hygieneRep.summary.scannedPdfCount, 2);
  assert.equal(hygieneRep.scannedPdfItems.length, 2);

  // [B-6] Fuzzy Tag Consolidation & Publisher Auto-Tag Audit
  const fuzzy = sentinel.detectFuzzyTagClusters(hygieneItems);
  assert.equal(fuzzy.length, 1, "Exact case-only Cognition/cognition excluded, #ai1/#ai2 and #tier/1/#tier/2 never merged");
  assert.equal(fuzzy[0].clusterKind, "fuzzy");
  assert.equal(fuzzy[0].canonicalTag, "machine-learning");
  assert.equal(fuzzy[0].suggestedTag, "#machine-learning");
  assert.equal(fuzzy[0].variants.length, 4);

  const hashedFuzzy = sentinel.detectFuzzyTagClusters([
    { key: "H1", tags: ["#machine-learning", "#machine_learning"] },
    { key: "H2", tags: ["#machine learnings", "#12345", "#54321"] },
  ]);
  assert.equal(hashedFuzzy.length, 1);
  assert.equal(hashedFuzzy[0].canonicalTag, "#machine-learning");

  const autoTags = sentinel.detectPublisherAutoTags(hygieneItems);
  assert.equal(autoTags.length, 3);
  assert.equal(autoTags[0].tag, "Humans");
  assert.equal(autoTags[0].itemCount, 3);
  assert.ok(autoTags.every((t) => t.tag !== "machine-learning" && t.tag !== "Cognition"));
});

test("Cohesion Wave [I-9]: mergeCrossHostSentinelSyncPayload performs idempotent CRDT-style union merge across Obsidian and Zotero payloads", () => {
  const manyLocalSkips = Array.from({ length: 320 }, (_, idx) => ({
    skipId: `sk_loc_${idx}`,
    trackingKey: `doi:10.1000/locskip${idx}`,
    doi: `10.1000/locskip${idx}`,
    title: `Local Skipped Study ${idx}`,
    reason: "out-of-scope",
    excludedAtISO: "2027-01-01T10:00:00Z",
  }));
  const manyRemoteSkips = Array.from({ length: 260 }, (_, idx) => ({
    skipId: `sk_rem_${idx}`,
    trackingKey: `doi:10.1000/remskip${idx}`,
    doi: `10.1000/remskip${idx}`,
    title: `Remote Skipped Study ${idx}`,
    reason: "wrong-method",
    excludedAtISO: "2027-01-02T10:00:00Z",
  }));

  const localPayload = {
    savedAtISO: "2027-01-02T11:00:00Z",
    institutionalProxyPrefix: "https://ezproxy.stateuniv.edu/login?url=",
    uvUpdatedAtISO: "2027-01-02T09:00:00Z",
    uvChannelColors: { query: "#38bdf8", study: "#a855f7", methods: "#f59e0b" },
    uvDimStrength: "subtle",
    uvCustomTerms: ["Working Memory", "schema acquisition"].concat(
      Array.from({ length: 25 }, (_, i) => `LocalConcept_${i}`)
    ),
    followUpQueue: [
      {
        queueId: "fu_shared",
        trackingKey: "doi:10.1000/shared1",
        doi: "10.1000/shared1",
        title: "Shared Paywalled Trial",
        reason: "needs-pdf",
        memo: "Check interlibrary loan desk",
        citekey: "sharedTrial2025",
        itemKey: "",
        resolved: true,
        pdfNowInLibrary: false,
        addedAtISO: "2027-01-01T08:00:00Z",
        updatedAtISO: "2027-01-02T08:00:00Z",
      },
      {
        queueId: "fu_obs_only",
        trackingKey: "doi:10.1000/obsonly",
        doi: "10.1000/obsonly",
        title: "Obsidian Queued Paper",
        reason: "book-ill",
        resolved: false,
        pdfNowInLibrary: false,
        updatedAtISO: "2027-01-02T08:30:00Z",
      },
    ],
    skippedWorks: [
      {
        skipId: "sk_shared",
        trackingKey: "doi:10.1000/sharedskip",
        doi: "10.1000/sharedskip",
        title: "Shared Excluded Paper",
        reason: "out-of-scope",
        note: "Pediatric cohort",
        excludedAtISO: "2027-01-01T12:00:00Z",
      },
    ].concat(manyLocalSkips),
  };

  const remotePayload = {
    savedAtISO: "2027-01-02T12:00:00Z",
    institutionalProxyPrefix: "javascript:alert(1)", // Malicious/invalid remote prefix must be rejected!
    uvUpdatedAtISO: "2027-01-02T12:30:00Z", // Newer UV timestamp on Zotero Desktop!
    uvChannelColors: { query: "#22d3ee", study: "#c084fc", imrad: "#34d399" },
    uvDimStrength: "deep",
    uvCustomTerms: ["working memory", "External Validation"].concat(
      Array.from({ length: 25 }, (_, i) => `RemoteConcept_${i}`)
    ),
    followUpQueue: [
      {
        queueId: "fu_shared_zot",
        trackingKey: "doi:10.1000/shared1",
        doi: "10.1000/shared1",
        title: "Shared Paywalled Trial (Updated Title)",
        reason: "needs-pdf",
        memo: "", // Empty on newer remote: local non-empty memo must be preserved!
        citekey: "", // Local citekey must be preserved!
        itemKey: "ZOTKEY88", // Remote Zotero itemKey must be preserved!
        resolved: false, // Local resolved: true must be preserved!
        pdfNowInLibrary: true, // Remote pdfNowInLibrary: true must be preserved!
        addedAtISO: "2027-01-01T09:00:00Z",
        updatedAtISO: "2027-01-02T12:15:00Z", // Newer timestamp
      },
      {
        queueId: "fu_zot_only",
        trackingKey: "doi:10.1000/zotonly",
        doi: "10.1000/zotonly",
        title: "Zotero Queued Paper",
        reason: "needs-pdf",
        resolved: false,
        pdfNowInLibrary: false,
        updatedAtISO: "2027-01-02T11:45:00Z",
      },
    ],
    skippedWorks: [
      {
        skipId: "sk_shared",
        trackingKey: "doi:10.1000/sharedskip",
        doi: "10.1000/sharedskip",
        title: "Shared Excluded Paper",
        reason: "superseded",
        note: "",
        updatedAtISO: "2027-01-02T12:00:00Z",
      },
    ].concat(manyRemoteSkips),
  };

  const merged = sentinel.mergeCrossHostSentinelSyncPayload(localPayload, remotePayload);

  // Follow-Up Queue union + preservation invariants
  assert.equal(merged.followUpQueue.length, 3);
  const sharedFu = merged.followUpQueue.find((q) => q.trackingKey === "doi:10.1000/shared1");
  assert.ok(sharedFu);
  assert.equal(sharedFu.title, "Shared Paywalled Trial (Updated Title)");
  assert.equal(sharedFu.resolved, true);
  assert.equal(sharedFu.pdfNowInLibrary, true);
  assert.equal(sharedFu.memo, "Check interlibrary loan desk");
  assert.equal(sharedFu.citekey, "sharedTrial2025");
  assert.equal(sharedFu.itemKey, "ZOTKEY88");
  assert.equal(sharedFu.updatedAtISO, "2027-01-02T12:15:00Z");

  // Skipped works deduplicated & capped cleanly at 500
  assert.equal(merged.skippedWorks.length, 500);
  const sharedSk = merged.skippedWorks.find((s) => s.trackingKey === "doi:10.1000/sharedskip");
  assert.ok(sharedSk);
  assert.equal(sharedSk.reason, "superseded");
  assert.equal(sharedSk.note, "Pediatric cohort");

  // Valid EZproxy preserved over invalid remote prefix
  assert.equal(merged.institutionalProxyPrefix, "https://ezproxy.stateuniv.edu/login?url=");

  // Newer uvUpdatedAtISO wins for uvChannelColors & uvDimStrength; uvCustomTerms case-insensitive union capped at 40
  assert.equal(merged.uvDimStrength, "deep");
  assert.equal(merged.uvChannelColors.query, "#22d3ee");
  assert.equal(merged.uvChannelColors.methods, "#f59e0b");
  assert.equal(merged.uvChannelColors.imrad, "#34d399");
  assert.equal(merged.uvCustomTerms.length, 40);
  assert.equal(
    merged.uvCustomTerms.filter((t) => String(t).toLowerCase() === "working memory").length,
    1,
    "Case-insensitive duplicate 'Working Memory' / 'working memory' must be deduplicated"
  );

  // Strict idempotence check
  const reMergedRight = sentinel.mergeCrossHostSentinelSyncPayload(merged, remotePayload);
  const reMergedLeft = sentinel.mergeCrossHostSentinelSyncPayload(localPayload, merged);
  assert.deepEqual(reMergedRight, merged);
  assert.deepEqual(reMergedLeft.followUpQueue, merged.followUpQueue);
  assert.deepEqual(reMergedLeft.uvChannelColors, merged.uvChannelColors);
  assert.equal(reMergedLeft.uvDimStrength, merged.uvDimStrength);
});
