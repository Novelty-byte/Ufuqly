// Domains of the official pages in Sources.xlsx (the rows marked "Official site? Yes"), for the scam check.
// Left out: .gov.pk and .edu.pk, which count by their ending, and sites where anyone can publish.
export const SOURCE_DOMAINS: readonly string[] = `
  aapt.org adb.org addisabeba.mae.ro adm-iu.postech.ac.kr admission.kaist.ac.kr admission.princeton.edu admission.stanford.edu
  admissions.dartmouth.edu admissions.duke.edu admissions.hku.hk admissions.kaust.edu.sa admissions.yale.edu admu-intl.unist.ac.kr ajkbise.net
  akdn.org amherst.edu ashg.org beamlineforschools.cern biasiswa.mohe.gov.my biselahore.com biselrk.com blueoceancompetition.org bowdoin.edu
  bowseat.org breakthroughjuniorchallenge.org cambridge-research.org cambridgeinternational.org campusfrance.org casecomp.org cemc.uwaterloo.ca
  chevening.org college.harvard.edu collegeadmissions.uchicago.edu cols.ksu.edu.sa conrad.spacecenter.org cscuk.fcdo.gov.uk dar.ksu.edu.sa
  deutschlandstipendium.de developer.apple.com diamondchallenge.org edu.sh.gov.cn english.shanghai.gov.cn epfl.ch erasmus-plus.ec.europa.eu
  essaycomp.org ethz.ch examinationboard.aku.edu finaid.brown.edu future.utoronto.ca gatescambridge.org geniusolympiad.org
  globalyouth.wharton.upenn.edu greatfuture.org.pk gsssh.ku.edu.tr hbku.edu.qa iaac.space icccenter.com ikmc.kangaroo.org.pk imamu.edu.sa
  immerse.education internationalresearcholympiad.org ippfdebate.com iu.edu.sa iymc.info johnlockeinstitute.com kau.edu.sa kfupm.edu.sa kgso.net
  knb.kemdiktisaintek.go.id knight-hennessy.stanford.edu ku.ac.ae laziodisco.it mae.ro mbzuai.ac.ae mfa.gov.bn mitadmissions.org mofa.go.kr
  monash.edu nationalgeographic.org ntu.edu.sg nusgs.nus.edu.sg nyuad.nyu.edu oga.site.nthu.edu.tw ox.ac.uk pakistanmathteam.com panso.org.pk
  pk.emb-japan.go.jp pnu.edu.sa polimi.it pomona.edu pssecm2m.com purplecomet.org pyims.org qu.edu.sa qualifications.pearson.com rhodeshouse.ox.ac.uk
  rotary.org rotary5300.org royalcwsociety.org sabanciuniv.edu sbs.ox.ac.uk scholarscup.org scholarships.unimelb.edu.au schwarzmanscholars.org
  sciencebowl.pk sciencespo.fr sidgwickprize.com stanfordmathtournament.org static.daad.de stipendiumhungaricum.hu study-uk.britishcouncil.org
  studyinjapan.go.jp studyinkorea.go.kr studyinnl.org studyinsaudi.sa swarthmore.edu technovationchallenge.org ted.immerse.education
  theearthprize.org turkiyeburslari.gov.tr twas.org ucl.ac.uk undergrad.admissions.columbia.edu uqu.edu.sa usaco.org usefp.org wellesley.edu
  williams.edu worldbank.org worldphoto.org wsb.wharton.upenn.edu www2.daad.de yenchingacademy.pku.edu.cn you.ubc.ca zayedsustainabilityprize.com
`
  .trim()
  .split(/\s+/);
