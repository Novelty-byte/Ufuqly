// The scam check's test set (UFUQLY_BUILD_NOTES.md section 8, item 5). Every message here was written for the
// tests, modelled on published scam reports; none is a real message, and none is shown to students as real.
import { describe, expect, it } from "vitest";
import { contestFee } from "./fee";
import { domainOf, hostOf, isOfficial, isShortLink, linksIn, officialDomains } from "./links";
import { matchRecords, type CheckRecord } from "./match";
import { scanRules, type RuleId } from "./rules";
import { cleanPost, redact } from "./text";
import { decide, type Findings, type LinkCheck, type SearchFinding } from "./verdict";

const record = (id: string, name: string, provider: string, url: string, kind: CheckRecord["kind"] = "scholarship"): CheckRecord => ({ id, kind, name, provider, url, lastChecked: "2026-12-10" });
const RECORDS = [
  record("sh", "Stipendium Hungaricum Scholarship", "Tempus Public Foundation", "https://stipendiumhungaricum.hu/apply/"),
  record("chev", "Chevening Scholarship", "UK Government", "https://www.chevening.org/scholarship/pakistan/"),
  record("csc", "Chinese Government Scholarship (CSC) – Bilateral Program via HEC", "HEC", "https://www.hec.gov.pk/english/scholarshipsgrants"),
  record("gks", "Global Korea Scholarship – Graduate (GKS-G)", "NIIED", "https://www.studyinkorea.go.kr/"),
  record("mext", "Japanese Government (MEXT) Scholarship – Undergraduate", "MEXT", "https://www.studyinjapan.go.jp/en/"),
  record("tr", "Türkiye Scholarships (Türkiye Bursları)", "YTB", "https://www.turkiyeburslari.gov.tr/"),
  record("harvard", "Harvard College International Financial Aid", "Harvard", "https://college.harvard.edu/financial-aid"),
  record("nstc", "NSTC (National Science Talent Contest): Physics", "HEC and PIEAS", "https://stem.edu.pk/nstc", "competition"),
  record("essay", "Harvard Crimson Global Essay Competition", "The Harvard Crimson", "https://essaycomp.org/", "competition"),
  record("astro", "Copernicus Astronomy Olympiad", "ICC", "https://icccenter.com/", "competition"),
  record("lumun", "LUMS Model United Nations (LUMUN)", "LUMS", "https://lumun.lums.edu.pk/", "competition"),
  record("great", "GREAT Scholarships (Pakistan)", "British Council", "https://study-uk.britishcouncil.org/"),
];
const KNOWN = officialDomains(RECORDS.map((r) => r.url));

const rulesOf = (post: string): RuleId[] => scanRules(cleanPost(post)).map((h) => h.rule);

describe("rules", () => {
  // After the FIA's 2024 case of an agent charging US$10,000 for fake HEC scholarships, and similar reports.
  const scams: [string, string, RuleId[]][] = [
    ["a paid agent", "HEC fully funded scholarship in Italy! Our agent will arrange your seat, we charge US$10,000 for the full process. 100% selection guaranteed.", ["fee", "guarantee"]],
    ["a processing fee to a wallet", "Congratulations! You are shortlisted for the PM Scholarship. Send processing fee Rs. 3,500 via Easypaisa to 0345-1234567 within 24 hours or your seat will be cancelled.", ["fee", "wallet", "mobile", "pressure"]],
    ["a confirmation charge", "Dear student, your scholarship is approved. Confirmation charges PKR 1500 are required to release the letter.", ["fee"]],
    ["a personal number", "Study free in Germany. No IELTS. WhatsApp +92 300 1234567 for details.", ["mobile"]],
    ["a WhatsApp link", "Free MBBS in China for FSc students, contact https://wa.me/923001234567", ["mobile"]],
    ["a short link", "Government of Punjab laptop and scholarship scheme 2027. Register: bit.ly/pm-scheme-27", ["short_link"]],
    ["styled letters", "𝐏𝐫𝐨𝐜𝐞𝐬𝐬𝐢𝐧𝐠 𝐟𝐞𝐞 only 2000", ["fee"]],
    ["WhatsApp bold and split words", "*Registration* *fee* Rs 500 through *Jazz Cash*", ["fee", "wallet"]],
    ["Urdu", "اسکالرشپ کے لیے رجسٹریشن فیس ایزی پیسہ پر ۰۳۴۵۱۲۳۴۵۶۷ پر بھیجیں", ["fee", "wallet", "mobile"]],
    ["Roman Urdu", "Scholarship confirm karne ke liye fees jama karwayen, jaldi karen", ["fee", "pressure"]],
    ["\"no\" about something else", "No IELTS required, processing fee Rs 5000", ["fee"]],
    ["\"fully funded\" and then a fee", "Fully funded, covers everything, you only pay a small file charge of Rs 4,000", ["fee"]],
    ["\"don't\" about something else", "Don't miss it, send Rs 2,000 by JazzCash", ["fee", "wallet"]],
    ["few seats", "Only 5 seats left for Turkey scholarship", ["pressure"]],
  ];
  it.each(scams)("%s", (_, post, expected) => {
    expect(rulesOf(post)).toEqual(expected);
  });

  const honest: [string, string][] = [
    ["what a scholarship covers", "Stipendium Hungaricum 2027-28 is open for Pakistani students. It covers tuition fees, a monthly stipend, accommodation and medical insurance. Apply at https://stipendiumhungaricum.hu"],
    ["no application fee", "There is no application fee for the Türkiye Scholarships. Applications are free of charge."],
    ["a warning from the provider", "HEC does not charge any fee for scholarships and will never ask you to pay through JazzCash. Beware of agents."],
    ["who pays the fee", "The programme will pay your visa fee and we also cover the application fee."],
    ["a fee that is waived", "Application fee: waived for Pakistani applicants. The programme will pay your visa fee."],
    ["100% funding", "The award gives 100% tuition coverage and a stipend of EUR 992 a month."],
    ["an email that comes quickly", "After you submit the form you will receive an email within 24 hours."],
    ["a landline and an official address", "Questions? Call 051-9040 0000 or write to scholarships@hec.gov.pk before 31 December 2026."],
    ["not a guarantee", "Meeting the criteria does not guarantee an award."],
    ["an ordinary deadline", "Apply now. Deadline 15 January 2027. Class 11 and 12 students can apply."],
    ["LinkedIn's own link", "Chevening applications are open: https://lnkd.in/abc123"],
  ];
  it.each(honest)("doesn't fire on %s", (_, post) => {
    expect(rulesOf(post)).toEqual([]);
  });

  it("quotes the post's own words, never a person's number", () => {
    const hits = scanRules(cleanPost("Send processing fee Rs. 3,500 to 0345-1234567 through Easypaisa"));
    expect(hits.find((h) => h.rule === "fee")?.quote).toContain("processing fee Rs. 3,500");
    expect(JSON.stringify(hits)).not.toMatch(/0345|1234567/);
    expect(scanRules(cleanPost("100% selection guaranteed by our agent. Processing fee Rs. 500 only. Hurry!")).map((h) => h.quote)).toEqual(["Processing fee Rs. 500 only", "100% selection guaranteed by our agent", "Hurry"]);
  });
});

describe("a real contest's own entry fee", () => {
  const nstc: CheckRecord = { ...record("nstc", "NSTC (National Science Talent Contest): Physics", "HEC and PIEAS", "https://stem.edu.pk/nptc/", "competition"), fee: "PKR 1000" };
  const tiers: CheckRecord = { ...record("astro", "Copernicus Astronomy Olympiad", "ICC", "https://icccenter.com/", "competition"), fee: "PKR 2,000 (through school); PKR 3,000 (private candidate)" };
  const REAL = "NSTC 2027 registration is open for Class 9 to 11. The registration fee is Rs. 1,000. Register by 31 January 2027: https://stem.edu.pk/nstc";
  const allowed = (text: string, records = [nstc], final?: string, status: LinkCheck["status"] = "opened") => {
    const post = cleanPost(text);
    return contestFee(post, records, linksIn(post).slice(0, 3).map((url) => ({ url, status, finalUrl: final ?? url, hops: 0 })))?.id ?? null;
  };

  it("counts when the contest, the amount and the link match our record", () => {
    expect(scanRules(cleanPost(REAL)).map((h) => h.rule)).toEqual(["fee"]);
    expect(allowed(REAL)).toBe("nstc");
    expect(allowed(`${REAL} Submit the fee at any bank branch. Questions: info@stem.edu.pk`)).toBe("nstc");
    expect(allowed("Copernicus Astronomy Olympiad: entry fee PKR 2,000 through school or PKR 3,000/- private. https://icccenter.com/astronomy-olympiad/", [tiers])).toBe("astro");
  });

  it.each([
    ["another amount", REAL.replace("1,000", "1,500")],
    ["a second fee", `${REAL} There is also a processing fee of Rs 500.`],
    ["a range", REAL.replace("Rs. 1,000", "Rs. 1,000 to 5,000")],
    ["an amount in thousands", REAL.replace("Rs. 1,000", "Rs 1k")],
    ["another currency", REAL.replace("Rs. 1,000", "$1,000")],
    ["no amount", REAL.replace("The registration fee is Rs. 1,000.", "Pay the registration fee.")],
    ["no link", REAL.replace(/: https.*$/, ".")],
    ["a second link that isn't the contest's", `${REAL} or https://hec.gov.pk/form`],
    ["a fourth link nobody opened", `${REAL} https://stem.edu.pk/a https://stem.edu.pk/b https://free-visa.example/`],
    ["a bank account", `${REAL} Deposit it in 0123-4567 8901.`],
    ["an IBAN", `${REAL} IBAN PK36SCBL0000001123456702`],
    ["the word account", `${REAL} Title of account: Ali.`],
    ["someone's email", `${REAL} Send the receipt to nstc.fee@gmail.com`],
    ["WhatsApp", `${REAL} WhatsApp us the receipt.`],
  ])("doesn't count with %s", (_, post) => {
    expect(allowed(post)).toBeNull();
  });

  it("counts when the contest's own site is too slow to open, but not when a slow link had already left it", () => {
    expect(allowed(REAL, [nstc], undefined, "failed")).toBe("nstc");
    expect(allowed(REAL, [nstc], "https://free-visa.example/", "failed")).toBeNull();
    expect(allowed(REAL, [nstc], undefined, "private")).toBeNull();
  });

  it("doesn't count when the link ends somewhere else, for a scholarship, or without our record", () => {
    expect(allowed(REAL, [nstc], "https://free-visa.example/")).toBeNull();
    expect(allowed(REAL, [{ ...nstc, kind: "scholarship" }])).toBeNull();
    expect(allowed(REAL, [])).toBeNull();
    expect(allowed(REAL, [{ ...nstc, fee: "Not stated" }])).toBeNull();
  });
});

describe("what leaves the server", () => {
  it("has no phone, CNIC, email or account number", () => {
    const post = cleanPost(
      "I am Ali 42101-1234567-1, 4210112345671, call 0300 1234567, +92-300-1234567, 923001234567, +44 7700 900123, (021) 3456 7890, a.b+c@gmail.com, IBAN PK36SCBL0000001123456702, form https://x.org/f?email=ali%40gmail.com&n=1#ali",
    );
    const clean = redact(post);
    expect(clean).not.toMatch(/4210|1234567|7700|3456|gmail|0000001|\?/);
    expect(clean).toContain("https://x.org/f");
  });

  it("keeps amounts, dates and years, which the search needs", () => {
    const post = "Rs 1,000,000 a year, deadline 2027-01-15 or 15/01/2027, session 2027-2028, US$10,000";
    expect(redact(post)).toBe(post);
  });
});

describe("links", () => {
  it("finds links with and without http, and nothing in ordinary text", () => {
    expect(linksIn("See https://hec.gov.pk/a. Or www.x.org, bit.ly/abc! Also stipendiumhungaricum.hu/apply).")).toEqual(["https://hec.gov.pk/a", "https://www.x.org/", "https://bit.ly/abc", "https://stipendiumhungaricum.hu/apply"]);
    expect(linksIn("Class 12.Apply now. Marks 85.5% e.g. FSc. ali@gmail.com")).toEqual([]);
    expect(linksIn("http://127.0.0.1/a http://[::1]/ http://localhost:3000/x http://2130706433/")).toEqual(["http://127.0.0.1/a", "http://[::1]/", "http://localhost:3000/x", "http://127.0.0.1/"]);
  });

  it("knows the registered domain", () => {
    expect(domainOf("admission.stanford.edu")).toBe("stanford.edu");
    expect(domainOf("scholarship.hec.gov.pk")).toBe("hec.gov.pk");
    expect(domainOf("www.cscuk.fcdo.gov.uk")).toBe("fcdo.gov.uk");
  });

  it("isn't fooled by look-alike addresses", () => {
    const official = (url: string) => isOfficial(hostOf(url), KNOWN);
    expect(["https://apply.stipendiumhungaricum.hu/", "https://eportal.hec.gov.pk/x", "https://www.pu.edu.pk"].map(official)).toEqual([true, true, true]);
    const fakes = ["https://hec-gov-pk.com", "https://hec.gov.pk.apply-now.xyz/", "https://hec.gov.pk@evil.com/", "https://evil.com/hec.gov.pk", "https://stipendiumhungaricum.hu.top", "https://facebook.com/hec"];
    expect(fakes.map(official)).toEqual(fakes.map(() => false));
  });

  it("knows a short link", () => {
    expect(["https://bit.ly/x", "https://www.tinyurl.com/x"].every(isShortLink)).toBe(true);
    expect(isShortLink("https://hec.gov.pk/bit.ly")).toBe(false);
  });
});

describe("our records", () => {
  const names = (post: string) => matchRecords(cleanPost(post), RECORDS).map((r) => r.id);
  it.each<[string, string[]]>([
    ["Stipendium Hungaricum 2027 is open", ["sh"]],
    ["Apply for the Chevening scholarships!", ["chev"]],
    ["CSC scholarship 2027 for Pakistani students", ["csc"]],
    ["Chinese Government Scholarships 2027/28", ["csc"]],
    ["GKS 2027 graduate track", ["gks"]],
    ["MEXT Japan undergraduate", ["mext"]],
    ["Turkey Scholarships are open", ["tr"]],
    ["Turkiye Burslari 2027", ["tr"]],
    ["NSTC registration opens", ["nstc"]],
    ["Harvard Crimson Global Essay Competition", ["essay"]],
    ["Harvard financial aid for international students", ["harvard"]],
    ["Study in Korea with a full scholarship", []],
    ["Fully funded government scholarship for Pakistani students", []],
    ["A talk about Copernicus", []],
    ["LUMS National Outreach Programme is open", []],
    ["Register for LUMUN 2027", ["lumun"]],
    ["LUMS Model United Nations 2027", ["lumun"]],
    ["GREAT opportunity for students", []],
    ["GREAT Scholarships 2027 are open", ["great"]],
  ])("%s", (post, expected) => {
    expect(names(post)).toEqual(expected);
  });
});

describe("the verdict", () => {
  const opened = (url: string, finalUrl = url): LinkCheck => ({ url, status: "opened", finalUrl, hops: url === finalUrl ? 0 : 1 });
  const found: SearchFinding = { official: { url: "https://stipendiumhungaricum.hu/", title: "Stipendium Hungaricum" }, warnings: [], named: true };
  const findings = (over: Partial<Findings>): Findings => ({ rules: [], records: [], links: [], search: found, finished: true, ...over });
  const sh = RECORDS[0];

  it("a post that breaks a rule stays Likely scam, whatever the web says", () => {
    const rules = scanRules(cleanPost("Stipendium Hungaricum: pay the processing fee of Rs 5,000. https://stipendiumhungaricum.hu"));
    expect(decide(findings({ rules, records: [sh], links: [opened(sh.url)] }), KNOWN)).toBe("scam");
  });

  it("a short link that leaves the official domain is Likely scam", () => {
    const post = cleanPost("Stipendium Hungaricum apply here https://bit.ly/sh-2027");
    expect(decide(findings({ rules: scanRules(post), records: matchRecords(post, RECORDS), links: [opened("https://bit.ly/sh-2027", "https://free-visa.example/")] }), KNOWN)).toBe("scam");
  });

  it("a real programme's post with its official link matches a verified programme", () => {
    const post = cleanPost("Stipendium Hungaricum 2027-28 is open. It covers tuition and a stipend. Apply: https://apply.stipendiumhungaricum.hu/");
    const real = findings({ rules: scanRules(post), records: matchRecords(post, RECORDS), links: linksIn(post).map((l) => opened(l)) });
    expect(decide(real, KNOWN)).toBe("verified");
    // the search says nothing (it didn't finish): our own record still holds
    expect(decide({ ...real, search: null }, KNOWN)).toBe("verified");
  });

  it("warnings on the web mean Be careful, also for a verified programme", () => {
    const search = { ...found, warnings: [{ claim: "Fake agents sell this scholarship", url: "https://hec.gov.pk/alert" }] };
    expect(decide(findings({ search, records: [sh], links: [opened(sh.url)] }), KNOWN)).toBe("careful");
  });

  it("our own record is an official page too, once the search has finished", () => {
    expect(decide(findings({ records: [sh], links: [opened("https://www.hec.gov.pk/")], search: { ...found, official: null } }), KNOWN)).toBe("no_signs");
    expect(decide(findings({ records: [sh], links: [opened("https://www.hec.gov.pk/")], search: null }), KNOWN)).toBe("unconfirmed");
  });

  it("an official page alone means No warning signs found, unless the post's own link goes elsewhere", () => {
    expect(decide(findings({}), KNOWN)).toBe("no_signs");
    expect(decide(findings({ links: [opened("https://pu.edu.pk/")] }), KNOWN)).toBe("no_signs");
    expect(decide(findings({ links: [opened("https://free-visa.example/")] }), KNOWN)).toBe("unconfirmed");
  });

  it("a private address, a link that didn't open, or nothing found is Can't confirm", () => {
    const refused: LinkCheck = { url: "http://192.168.1.10/", status: "private", finalUrl: "http://192.168.1.10/", hops: 0 };
    expect(decide(findings({ links: [refused], records: [sh] }), KNOWN)).toBe("unconfirmed");
    expect(decide(findings({ links: [{ ...refused, status: "failed" }] }), KNOWN)).toBe("unconfirmed");
    expect(decide(findings({ search: { ...found, official: null } }), KNOWN)).toBe("unconfirmed");
    expect(decide(findings({ records: [sh] , search: null }), KNOWN)).toBe("unconfirmed");
  });

  it("one official link doesn't cover for another that isn't", () => {
    expect(decide(findings({ records: [sh], links: [opened(sh.url), opened("https://free-visa.example/")] }), KNOWN)).toBe("unconfirmed");
  });

  it("web checks that didn't finish leave the rules' answer", () => {
    expect(decide(findings({ finished: false, records: [sh], links: [opened(sh.url)] }), KNOWN)).toBe("unconfirmed");
  });
});
