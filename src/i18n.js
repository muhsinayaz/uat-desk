// Interface language. The English text is the key, so the code stays readable and a missing entry falls back to English.
// No DOM here: the unit tests run these functions in Node, where the language stays English.

const KEY = 'uat-desk:lang';
export const LANGS = ['en', 'tr'];
let lang = 'en';

export function getLang() {
  return lang;
}

/** An explicit ?lang= wins, then the saved choice, then the browser language. */
export function pickLang({ query, saved, browser }) {
  if (LANGS.includes(query)) return query;
  if (LANGS.includes(saved)) return saved;
  return String(browser ?? '').toLowerCase().startsWith('tr') ? 'tr' : 'en';
}

export function initLang() {
  let saved = null;
  try {
    saved = localStorage.getItem(KEY);
  } catch {
    // Storage is blocked: fall through to the browser language.
  }
  lang = pickLang({ query: new URLSearchParams(location.search).get('lang'), saved, browser: navigator.language });
}

export function setLang(next) {
  lang = LANGS.includes(next) ? next : 'en';
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // The choice still holds until the page is closed.
  }
}

/** Translate a text and fill its {placeholders}. Numbers are written the way the language writes them. */
export function t(text, params = {}) {
  const template = lang === 'tr' ? (TR[text] ?? text) : text;
  return template.replace(/\{(\w+)\}/g, (_, name) => {
    const value = params[name];
    return typeof value === 'number' ? value.toLocaleString(lang) : String(value ?? '');
  });
}

/** Lower case without accents, so "istek" finds "İstek" and file names keep their letters. */
export function fold(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ı/g, 'i');
}

export const TR = {
  // Header and footer
  Main: 'Ana menü',
  Language: 'Dil',
  Cases: 'Testler',
  Review: 'Gözden geçir',
  Run: 'Test et',
  'Open points': 'Açık konular',
  Progress: 'İlerleme',
  'Sign-off': 'Onay',
  Tester: 'Test eden',
  'Your name': 'Adın',
  'Data stays in this browser. Nothing is uploaded.': 'Veriler bu tarayıcıda kalır, hiçbir yere gönderilmez.',
  Source: 'Kaynak kod',
  'Untitled UAT session': 'Adsız kabul testi',
  'Untitled session': 'Adsız oturum',

  // Intro
  'Is the new system ready to go live?': 'Yeni sistem canlıya geçmeye hazır mı?',
  'Go through your test cases with the stakeholders before the build, catch the questions nobody asked, then test and get a sign-off page.':
    'Test senaryolarını geliştirme başlamadan paydaşlarla gözden geçir, sorulmamış soruları yakala, sonra test et ve imzaya hazır onay sayfasını al.',
  'Try with sample cases': 'Örnek testlerle dene',

  // Cases
  Session: 'Oturum',
  'Session name': 'Oturum adı',
  'Release 4.2 UAT': 'Sürüm 4.2 kabul testi',
  'System under test': 'Test edilen sistem',
  'Training requests': 'Eğitim talepleri',
  'Build or version': 'Sürüm',
  'Test cases': 'Testler',
  'This session has {n} cases. Importing more lets you replace them or add to them.':
    'Bu oturumda {n} test var. Yeni test aktarırken bunların yerine koyabilir ya da üzerine ekleyebilirsin.',
  'Copy the rows from Excel or Google Sheets, including the header row, and paste them here, or open the Excel or CSV file. Columns are matched by their header: Id, Title, Steps, Expected result, Group, Criteria, Priority, Tester.':
    "Satırları başlık satırıyla birlikte Excel'den ya da Google E-Tablolar'dan kopyalayıp buraya yapıştır ya da Excel veya CSV dosyasını aç. Sütunlar başlığından tanınır: No, Başlık, Adımlar, Beklenen sonuç, Grup, Kriter, Öncelik, Test eden.",
  'Paste from a spreadsheet': 'Tablodan yapıştır',
  'Read pasted rows': 'Yapıştırılanı oku',
  'Open Excel or CSV file': 'Excel ya da CSV dosyası aç',
  'This is the old Excel format. Save it as .xlsx, or copy the rows and paste them.':
    'Bu eski Excel biçimi. Dosyayı .xlsx olarak kaydet ya da satırları kopyalayıp yapıştır.',
  'This Excel file could not be read. Copy the rows and paste them instead.': 'Bu Excel dosyası okunamadı. Satırları kopyalayıp yapıştır.',
  '(none)': '(yok)',
  'Column {n}': 'Sütun {n}',
  'This session already has {n} cases': 'Bu oturumda zaten {n} test var',
  'Replace them': 'Yerine koy',
  'Add to them': 'Üzerine ekle',
  'Replacing keeps the result of every case whose title, steps and expected result stay the same.':
    'Yerine koyunca başlığı, adımları ve beklenen sonucu aynı kalan testlerin sonucu korunur.',
  'Import and delete {n} results': 'Aktar ve {n} sonucu sil',
  '{n} recorded results belong to cases that changed or are no longer in the list. They will be deleted. Press the button again to go on.':
    'Girilmiş {n} sonuç, değişen ya da listede olmayan testlere ait ve silinecek. Devam etmek için düğmeye yeniden bas.',
  'Check the columns': 'Sütunları kontrol et',
  '{n} rows found. Pick which column holds each field. Title is required.':
    '{n} satır bulundu. Hangi bilginin hangi sütunda olduğunu kontrol et. Başlık zorunlu.',
  Preview: 'Önizleme',
  'No rows with a title. Check the Title column.': 'Başlığı olan satır yok. Başlık sütununu kontrol et.',
  'Import {n} cases': '{n} testi aktar',
  Cancel: 'Vazgeç',
  'Paste at least a header row and one test case.': 'En az bir başlık satırı ve bir test yapıştır.',
  '{n} cases added.': '{n} test eklendi.',
  '{n} cases added, {skipped} skipped because their id already exists.': '{n} test eklendi, {skipped} test numarası zaten olduğu için atlandı.',
  '{n} cases imported.': '{n} test aktarıldı.',
  '{n} warnings.': '{n} uyarı var.',
  'Row {row}: id {id} appears twice; the second one was renamed.': 'Satır {row}: {id} numarası iki kez geçiyor, ikincisinin numarası değiştirildi.',

  // Fields
  Id: 'No',
  Title: 'Başlık',
  Steps: 'Adımlar',
  'Expected result': 'Beklenen sonuç',
  Group: 'Grup',
  Criteria: 'Kriter',
  Priority: 'Öncelik',
  Ungrouped: 'Grupsuz',

  // Run
  'Search id, title, criteria': 'No, başlık ya da kriter ara',
  'Search cases': 'Testlerde ara',
  'Filter by group': 'Gruba göre süz',
  'All groups': 'Tüm gruplar',
  'Filter by status': 'Duruma göre süz',
  'All statuses': 'Tüm durumlar',
  '{done} of {total} run': '{total} testin {done} tanesi yapıldı',
  'No case matches the filter.': 'Süzgece uyan test yok.',
  Assigned: 'Atanan',
  Remove: 'Kaldır',
  'No steps given': 'Adım yazılmamış',
  'No expected result given': 'Beklenen sonuç yazılmamış',
  Result: 'Sonuç',
  'Shortcut: {key}': 'Kısayol: {key}',
  Clear: 'Temizle',
  'Recorded by {by} at {at}': 'Kaydeden: {by}, {at}',
  'Recorded by {by}': 'Kaydeden: {by}',
  'Recorded at {at}': 'Kayıt: {at}',
  'Actual result': 'Gerçekleşen sonuç',
  'What happened': 'Ne oldu',
  Severity: 'Önem',
  Choose: 'Seç',
  'Defect or blocker': 'Hata ya da engel',
  'Defect id or a short description': 'Hata numarası ya da kısa açıklama',
  Evidence: 'Kanıt',
  'Evidence. Paste a screenshot here or choose image files.': 'Kanıt. Ekran görüntüsünü buraya yapıştır ya da görsel seç.',
  'Paste a screenshot (Ctrl+V) or': 'Ekran görüntüsünü yapıştır (Ctrl+V) ya da',
  'choose image files': 'görsel seç',
  Previous: 'Önceki',
  'Next case': 'Sonraki test',
  'Keys: P pass, F fail, B blocked, S skip, J next, K previous.': 'Tuşlar: P geçti, F kaldı, B engellendi, S atlandı, J sonraki, K önceki.',

  // Testing together
  'Testing together': 'Birlikte test',
  'Give each group of cases to a tester and send everyone their own file. They open it here with Import session, record their results, export the session and send it back. You add the files and get one report.':
    'Her test grubunu bir kişiye ver ve herkese kendi dosyasını gönder. Dosyayı burada Oturum yükle ile açar, sonuçlarını girer, oturumu indirip sana geri yollar. Gelen dosyaları ekleyince tek rapor olur.',
  '1. Who tests what': '1. Kim neyi test edecek',
  'Several testers': 'Birden çok kişi',
  Name: 'Ad',
  '2. Send the files': '2. Dosyaları gönder',
  'File for {name} ({n})': '{name} için dosya ({n})',
  'Write at least one name above.': 'Yukarıya en az bir ad yaz.',
  '{n} case has no tester yet.': '{n} testin sorumlusu yok.',
  '{n} cases have no tester yet.': '{n} testin sorumlusu yok.',
  '3. Add the results that come back': '3. Gelen sonuçları ekle',
  'Add result files': 'Sonuç dosyalarını ekle',
  'The newest result of each case is kept. Adding the same file twice changes nothing.':
    'Her testin en yeni sonucu kalır. Aynı dosyayı iki kez eklemek bir şeyi değiştirmez.',
  '{file}: this file belongs to another session or its cases are different, nothing was added.': '{file}: bu dosya başka bir oturuma ait ya da testleri farklı, bir şey eklenmedi.',
  '{file}: results added: {n}, points added: {points}.': '{file}: {n} sonuç ve {points} konu eklendi.',
  'Older results left out: {n}.': 'Daha eski olduğu için alınmayan sonuç: {n}.',
  'Cases skipped because they are different here: {n}.': 'Buradaki haliyle aynı olmadığı için atlanan test: {n}.',
  'The file is not complete. These screenshots could not be read: {names}. Do not delete the session here.':
    'Dosya eksik. Şu ekran görüntüleri okunamadı: {names}. Buradaki oturumu silme.',
  'Your last changes are not saved, so this session stays open. Export it, or delete a session you no longer need, and try again.':
    'Son değişikliklerin kaydedilmedi, bu yüzden oturum açık kalıyor. Oturumu indir ya da artık gerekmeyen bir oturumu silip yeniden dene.',
  'Test again in round {n}': '{n}. turda yeniden test et',
  'This result is from an earlier round and stays as it is.': 'Bu sonuç önceki turdan, olduğu gibi korunuyor.',
  'This session was deleted in another tab.': 'Bu oturum başka bir sekmede silindi.',
  'The screenshots were not added because another session or round was opened. Add them again.':
    'Başka bir oturum ya da tur açıldığı için ekran görüntüleri eklenmedi. Yeniden ekle.',
  'Copy as bug report': 'Hata kaydı olarak kopyala',
  'Steps, expected and actual result as text, ready for Jira or an email.': "Adımlar, beklenen ve gerçekleşen sonuç metin olarak; Jira'ya ya da e-postaya yapıştırılır.",

  // Sessions and rounds
  Sessions: 'Oturumlar',
  'One session per release or project. All of them stay in this browser; export the ones that matter.':
    'Her sürüm ya da proje için bir oturum. Hepsi bu tarayıcıda durur; önemli olanları indirip sakla.',
  'Open now': 'Şu an açık',
  'Open session': 'Aç',
  'Click again to delete with its screenshots': 'Ekran görüntüleriyle silmek için yeniden tıkla',
  'Last change': 'Son değişiklik',
  Actions: 'İşlemler',
  'No sessions yet.': 'Henüz oturum yok.',
  'New session started.': 'Yeni oturum başladı.',
  'New session started. The previous one is under Sessions; click the name at the top.':
    'Yeni oturum başladı. Önceki, Oturumlar sayfasında duruyor; üstteki ada tıkla.',
  'picture not found in this browser': 'görsel bu tarayıcıda bulunamadı',
  Round: 'Tur',
  Rounds: 'Turlar',
  'Round {n}': '{n}. tur',
  'Round {n}: {status}': '{n}. tur: {status}',
  'Earlier rounds': 'Önceki turlar',
  '{n} case failed or is blocked. When the fix is in, test only that one again.': '{n} test kaldı ya da engellendi. Düzeltme gelince yalnız onu yeniden test et.',
  '{n} cases failed or are blocked. When the fixes are in, test only those again.': '{n} test kaldı ya da engellendi. Düzeltmeler gelince yalnız bunları yeniden test et.',
  'Start round {n}': '{n}. turu başlat',
  'Round {n} has started. Nothing is recorded in it yet.': '{n}. tur başladı, henüz sonuç girilmedi.',
  'Go back to round {n}': '{n}. tura geri dön',

  // Review and points
  'Open this screen in a meeting with the stakeholders, before the build if you can. Read each case aloud and agree on it, or write down what is still unclear.':
    'Bu ekranı paydaşlarla toplantıda aç, mümkünse geliştirme başlamadan. Her senaryoyu birlikte okuyun; ya anlaşın ya da belirsiz kalanı yazın.',
  '{done} of {total} agreed': '{total} testin {done} tanesinde anlaşıldı',
  'Not reviewed': 'Bakılmadı',
  'Has open points': 'Açık konusu var',
  Agreed: 'Anlaşıldı',
  'Is this how it should work?': 'Böyle mi olmalı?',
  'Yes, agreed': 'Evet, anlaştık',
  'There is a question': 'Soru var',
  'Something is missing': 'Eksik var',
  'Close the open points below before you agree on this case.': 'Bu testte anlaşmadan önce aşağıdaki açık konuları kapat.',
  'Did anyone ask this?': 'Bunu soran oldu mu?',
  'Often forgotten questions. Pick one to write it down for this case.': 'Sık unutulan sorular. Birine basınca bu test için konu olarak yazılır.',
  'Who must not be able to see or do this?': 'Bunu kim görmemeli ya da yapamamalı?',
  'What happens if the person who decides is away?': 'Karar verecek kişi izindeyse ne olur?',
  'What if it is changed, cancelled or withdrawn halfway?': 'Yarı yolda değişirse, iptal edilirse ya da geri çekilirse ne olur?',
  'What happens exactly at the limit, just below it and just above it?': 'Tam sınırda, hemen altında ve hemen üstünde ne olur?',
  'What if the information is missing or wrong?': 'Bilgi eksik ya da yanlış girilirse ne olur?',
  'Who needs to be told, and when?': 'Kime, ne zaman haber gitmeli?',
  'What if the same thing is entered twice?': 'Aynı kayıt iki kez girilirse ne olur?',
  'What happens to the records that already exist?': 'Şu anda var olan kayıtlara ne olacak?',
  'Who will need a report or the history of this later?': 'Bunun raporuna ya da geçmişine sonradan kim ihtiyaç duyar?',
  'Which exceptions are handled by phone or email today?': 'Bugün telefonla ya da e-postayla çözülen istisnalar neler?',
  'Which team is affected but not in this meeting?': 'Etkilenen ama bu toplantıda olmayan ekip hangisi?',
  'Write it down for {id}': '{id} için konu yaz',
  'Write down a general point': 'Genel bir konu yaz',
  Type: 'Tür',
  Question: 'Soru',
  'Missing requirement': 'Eksik gereksinim',
  'New request': 'Yeni istek',
  'Who should answer': 'Kime sorulacak',
  Finance: 'Finans',
  'Needed by': 'Son tarih',
  Point: 'Konu',
  'What is unclear, missing or new': 'Belirsiz, eksik ya da yeni olan ne',
  'Add point': 'Konuyu ekle',
  'Write the point first.': 'Önce konuyu yaz.',
  General: 'Genel',
  'Found before testing': 'Testten önce bulundu',
  'Found during testing': 'Test sırasında bulundu',
  Overdue: 'Tarihi geçti',
  'Answer or decision': 'Cevap ya da karar',
  'Open again': 'Yeniden aç',
  'Close point': 'Konuyu kapat',
  'Click again to delete': 'Silmek için yeniden tıkla',
  Delete: 'Sil',
  'open points. Questions nobody has answered, requirements the analysis missed, and new requests.':
    'açık konu. Cevaplanmamış sorular, analizde atlanan gereksinimler ve yeni istekler.',
  'Copy as text': 'Metin olarak kopyala',
  'Grouped by person, ready for an email or meeting notes.': 'Kişilere göre gruplu; e-postaya ya da toplantı notuna yapıştırılır.',
  Copied: 'Kopyalandı',
  'The browser did not allow copying.': 'Tarayıcı kopyalamaya izin vermedi.',
  'Nobody assigned yet': 'Kime sorulacağı belli değil',
  'by {day}': 'son tarih {day}',
  'Closed points': 'Kapanan konular',
  'Did something new come up?': 'Yeni bir konu mu çıktı?',
  'If it works as agreed but something was never discussed, write it down here. The case can still pass.':
    'Anlaşıldığı gibi çalışıyor ama hiç konuşulmamış bir şey çıktıysa buraya yaz. Test yine de geçebilir.',
  'What came up': 'Neler çıktı',
  'Defects (failed cases)': 'Hata (kalan test)',
  'Missing requirements': 'Eksik gereksinim',
  Questions: 'Soru',
  'New requests': 'Yeni istek',
  'Cases agreed in review': 'Baştan anlaşılan test',
  'Points found before testing': 'Testten önce bulunan konu',
  Closed: 'Kapandı',
  Open: 'Açık',

  // Statuses and severities
  Passed: 'Geçti',
  Failed: 'Kaldı',
  Blocked: 'Engellendi',
  Skipped: 'Atlandı',
  'Not run': 'Yapılmadı',
  critical: 'kritik',
  major: 'büyük',
  minor: 'küçük',
  cosmetic: 'görsel',
  'Not set': 'Seçilmedi',

  // Progress
  '{n}%': '%{n}',
  'run ({done} of {total}). Pass rate of decided cases: {rate}%.': 'yapıldı ({done}/{total}). Geçti ya da kaldı denenlerde geçme oranı: %{rate}.',
  'By group': 'Gruplara göre',
  'Open defects and blockers': 'Açık hatalar ve engeller',
  'None so far.': 'Şimdilik yok.',
  Case: 'Test',
  Status: 'Durum',
  Defect: 'Hata',

  // Sign-off
  'Print or save as PDF': 'Yazdır ya da PDF kaydet',
  'CSV for': 'CSV biçimi',
  'Excel (comma)': 'Excel (virgül)',
  'Excel, European or Turkish locale (semicolon)': 'Türkçe Excel (noktalı virgül)',
  'Export results as CSV': 'Sonuçları CSV indir',
  'Export session': 'Oturumu indir',
  'Import session': 'Oturum yükle',
  'Start a new session': 'Yeni oturum başlat',
  'UAT sign-off: {name}': 'Kabul testi onayı: {name}',
  System: 'Sistem',
  Build: 'Sürüm',
  Executed: 'Yapılan',
  Decision: 'Karar',
  'Suggested from the results:': 'Sonuçlara göre öneri:',
  'The person signing decides.': 'Kararı imzalayan verir.',
  Go: 'Canlıya geçilsin',
  'Go with conditions': 'Şartlı geçilsin',
  'No-go': 'Geçilmesin',
  'The results changed after an earlier decision ({decision}). It no longer applies; decide and sign again.':
    'Önceki karardan ({decision}) sonra sonuçlar değişti. O karar artık geçerli değil; yeniden karar verip imzalayın.',
  'Conditions and notes': 'Şartlar ve notlar',
  'For example: UAT-09 is fixed and retested before go-live': 'Örneğin: UAT-09 canlıya geçmeden düzeltilip yeniden test edilecek',
  'Signed by': 'İmzalayan',
  Role: 'Görevi',
  'Business owner': 'İş birimi sorumlusu',
  Date: 'Tarih',
  'None.': 'Yok.',
  'All cases': 'Tüm testler',
  'No test cases yet': 'Henüz test yok',
  'Start on the <a href="#/import">Cases</a> page: paste them from a spreadsheet or try the sample.':
    '<a href="#/import">Testler</a> sayfasından başla: tablodan yapıştır ya da örneği dene.',
  'Session imported: {n} cases.': 'Oturum yüklendi: {n} test.',

  // Suggested decision
  'No test cases yet.': 'Henüz test yok.',
  '{n} critical defect is open.': '{n} kritik hata açık.',
  '{n} critical defects are open.': '{n} kritik hata açık.',
  '{n} case has not been run.': '{n} test henüz yapılmadı.',
  '{n} cases have not been run.': '{n} test henüz yapılmadı.',
  '{n} failed or blocked case has no severity yet.': 'Kalan ya da engellenen {n} testin önemi seçilmedi.',
  '{n} failed or blocked cases have no severity yet.': 'Kalan ya da engellenen {n} testin önemi seçilmedi.',
  '{n} non-critical defect is open.': 'Kritik olmayan {n} hata açık.',
  '{n} non-critical defects are open.': 'Kritik olmayan {n} hata açık.',
  '{n} case was skipped.': '{n} test atlandı.',
  '{n} cases were skipped.': '{n} test atlandı.',
  '{n} question or missing requirement is still open.': '{n} soru ya da eksik gereksinim hâlâ açık.',
  '{n} questions or missing requirements are still open.': '{n} soru ya da eksik gereksinim hâlâ açık.',
  'All cases were run and none is failed or blocked.': 'Tüm testler yapıldı; kalan ya da engellenen yok.',

  // Export and storage
  'Executed at': 'Test zamanı',
  'The browser storage is full. Export a session you no longer need and delete it.':
    'Tarayıcının depolama alanı doldu. Artık gerekmeyen bir oturumu indirip sil.',
  'The session could not be saved in this browser.': 'Oturum bu tarayıcıda kaydedilemedi.',
  'This file is not a UAT Desk session export.': 'Bu dosya UAT Desk oturum dosyası değil.',
  'This file has a point the app cannot read.': 'Bu dosyada okunamayan bir konu var.',
  'This file has a result with an unknown status.': 'Bu dosyada durumu tanınmayan bir sonuç var.',
};
