// Sample UAT cases for a fictional training request approval workflow.
// The criteria ids match the example in github.com/muhsinayaz/criteria-coverage.
const EN = [
  ['Id', 'Group', 'Title', 'Steps', 'Expected result', 'Criteria', 'Priority'],
  ['UAT-01', 'Submitting a request', 'Submit a complete request', '1. Sign in as Alex\n2. Fill course, provider, cost 750 and a start date next month\n3. Submit', 'Request is listed under My requests with status Pending manager', 'TR-01, TR-05', 'High'],
  ['UAT-02', 'Submitting a request', 'Submit with required fields empty', '1. Sign in as Alex\n2. Submit the empty form', 'Request is not saved. Course name, cost and start date are marked as missing', 'TR-02', 'High'],
  ['UAT-03', 'Submitting a request', 'Cost above the maximum', '1. Fill the form with cost 10,000.01\n2. Submit', 'Cost field shows that the maximum is 10,000', 'TR-03', 'Medium'],
  ['UAT-04', 'Submitting a request', 'Start date in the past', '1. Fill the form with yesterday as start date\n2. Submit', 'Start date field shows that it cannot be in the past', 'TR-04', 'Medium'],
  ['UAT-05', 'Manager decision', 'Manager approves', '1. Alex submits a request of 900\n2. Sign in as Sam\n3. Approve it', 'Alex sees the request as Approved', 'TR-06', 'High'],
  ['UAT-06', 'Manager decision', 'Reject without a comment', '1. Sign in as Sam\n2. Press Reject without writing a comment', 'Rejection is refused and the request stays pending', 'TR-07', 'Medium'],
  ['UAT-07', 'Manager decision', 'Employee sees rejection reason', '1. Sam rejects with a comment\n2. Sign in as Alex', 'The comment is shown next to the rejected request', 'TR-07', 'Medium'],
  ['UAT-08', 'Manager decision', 'Manager cannot approve own request', '1. Sam submits a request\n2. Check Sam\'s queue\n3. Sign in as Robin', 'Request is not in Sam\'s queue. Robin can decide on it', 'TR-08', 'High'],
  ['UAT-09', 'Budget limit', 'Request above 2,000 goes to learning team', '1. Alex submits 2,000.01\n2. Sam approves', 'Status is Pending learning team and Kim sees it', 'TR-09', 'High'],
  ['UAT-10', 'Budget limit', 'Request of exactly 2,000', '1. Alex submits 2,000\n2. Sam approves', 'Status is Approved without the learning team step', 'TR-10', 'High'],
  ['UAT-11', 'Withdrawing', 'Withdraw a pending request', '1. Alex submits a request\n2. Withdraw it', 'Status is Withdrawn and the request leaves Sam\'s queue', 'TR-12', 'Medium'],
  ['UAT-12', 'Notifications', 'Email on decision', '1. Sam approves a request\n2. Check Alex\'s inbox', 'An email names the course and the decision', 'TR-13', 'Low'],
];

const TR = [
  ['No', 'Grup', 'Başlık', 'Adımlar', 'Beklenen sonuç', 'Kriter', 'Öncelik'],
  ['UAT-01', 'Talep açma', 'Eksiksiz talep gönderme', '1. Deniz olarak giriş yap\n2. Eğitim, kurum, 750 tutar ve gelecek aydan bir başlangıç tarihi gir\n3. Gönder', 'Talep, Taleplerim listesinde Yönetici onayında durumuyla görünür', 'TR-01, TR-05', 'Yüksek'],
  ['UAT-02', 'Talep açma', 'Zorunlu alanlar boşken gönderme', '1. Deniz olarak giriş yap\n2. Formu boş gönder', 'Talep kaydedilmez. Eğitim adı, tutar ve başlangıç tarihi eksik olarak işaretlenir', 'TR-02', 'Yüksek'],
  ['UAT-03', 'Talep açma', 'Üst sınırı aşan tutar', '1. Formu 10.000,01 tutarla doldur\n2. Gönder', 'Tutar alanı üst sınırın 10.000 olduğunu gösterir', 'TR-03', 'Orta'],
  ['UAT-04', 'Talep açma', 'Geçmiş başlangıç tarihi', '1. Formu dünün tarihiyle doldur\n2. Gönder', 'Tarih alanı geçmiş bir gün seçilemeyeceğini gösterir', 'TR-04', 'Orta'],
  ['UAT-05', 'Yönetici kararı', 'Yönetici onayı', '1. Deniz 900 tutarında talep açar\n2. Can olarak giriş yap\n3. Talebi onayla', 'Deniz talebi Onaylandı durumunda görür', 'TR-06', 'Yüksek'],
  ['UAT-06', 'Yönetici kararı', 'Açıklama yazmadan reddetme', '1. Can olarak giriş yap\n2. Açıklama yazmadan Reddet düğmesine bas', 'Ret kabul edilmez, talep beklemede kalır', 'TR-07', 'Orta'],
  ['UAT-07', 'Yönetici kararı', 'Çalışan ret nedenini görür', '1. Can açıklama yazarak reddeder\n2. Deniz olarak giriş yap', 'Açıklama, reddedilen talebin yanında görünür', 'TR-07', 'Orta'],
  ['UAT-08', 'Yönetici kararı', 'Yönetici kendi talebini onaylayamaz', '1. Can bir talep açar\n2. Can için onay listesine bak\n3. Ece olarak giriş yap', 'Talep Can için listede yoktur. Kararı Ece verebilir', 'TR-08', 'Yüksek'],
  ['UAT-09', 'Bütçe sınırı', '2.000 üstü talep eğitim ekibine gider', '1. Deniz 2.000,01 tutarında talep açar\n2. Can onaylar', 'Durum Eğitim ekibi onayında olur ve talebi Umut görür', 'TR-09', 'Yüksek'],
  ['UAT-10', 'Bütçe sınırı', 'Tam 2.000 tutarında talep', '1. Deniz 2.000 tutarında talep açar\n2. Can onaylar', 'Durum, eğitim ekibi adımı olmadan Onaylandı olur', 'TR-10', 'Yüksek'],
  ['UAT-11', 'Geri çekme', 'Bekleyen talebi geri çekme', '1. Deniz bir talep açar\n2. Talebi geri çeker', 'Durum Geri çekildi olur, talep yöneticinin listesinden çıkar', 'TR-12', 'Orta'],
  ['UAT-12', 'Bildirimler', 'Karar e-postası', '1. Can bir talebi onaylar\n2. Deniz için gelen kutusuna bak', 'E-postada eğitimin adı ve karar yazar', 'TR-13', 'Düşük'],
];

const toTsv = (rows) => rows.map((row) => row.map((cell) => (/[\t\n"]/.test(cell) ? `"${cell.replace(/"/g, '""')}"` : cell)).join('\t')).join('\n');

export const SAMPLE = {
  en: { session: { name: 'Training requests 1.0 UAT', system: 'Training requests', build: '1.0.0' }, tsv: toTsv(EN) },
  tr: { session: { name: 'Eğitim talepleri 1.0 kabul testi', system: 'Eğitim talepleri', build: '1.0.0' }, tsv: toTsv(TR) },
};
