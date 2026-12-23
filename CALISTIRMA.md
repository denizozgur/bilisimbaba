# Bilişim Baba'yı çalıştırma

Bu rehber oyunu bir Mac'te, Noel Baba'yı Claude Haiku 5.5 (Anthropic API) ile konuşturarak çalıştırmayı anlatır.
Güçlü bir ekran kartına gerek yoktur, ama etkinlik boyunca internet bağlantısı gerekir.

API'ye yalnızca konuşma gider: suçlama, Noel Baba'nın cümleleri ve oyuncunun yazdıkları.
Oyuncunun adı ve öğrenci numarası gönderilmez. Oyuncu mesajına kendi adını yazarsa, o da mesajla birlikte gider.

---

## 1. Bir kere yapılacaklar

### uv'yi kur

Oyun Python ile yazıldı. Paketleri [uv](https://docs.astral.sh/uv/) yönetiyor.

```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

Kurulumdan sonra terminali kapatıp yeniden aç.

### Anthropic CLI'yı (`ant`) kur

```bash
curl -fsSL https://platform.claude.com/install/ant.sh | sh
```

### API'ye giriş yap

```bash
ant auth login
```

- Tarayıcıda bir sekme açılır. **Claude Console** hesabınla giriş yap. Bu hesap claude.ai hesabından ayrıdır, yoksa aynı sekmeden açabilirsin.
- Bir organizasyon ve workspace seçip onay ver.
- Onay verene kadar terminali kapatma. Komut, tarayıcının geri dönmesini bekliyor.
- Terminalde organizasyon adın ve e-postan görününce giriş tamamdır.

Bunun yerine API anahtarı da kullanabilirsin. https://platform.claude.com/keys/api-keys adresinden bir anahtar oluştur ve oyunu başlattığın terminalde `export ANTHROPIC_API_KEY=...` ile tanımla. Anahtarı kimseyle paylaşma ve dosyalara yazma.

### Kredi yükle

Console'da **Billing** bölümünden kredi yükle. Max, Ultra ya da Team aboneliğin varsa aylık API kredini claude.ai'de *Settings → Billing* bölümünden talep edebilirsin.

Maliyet bir oyun için yaklaşık $0,003. **5 dolar yaklaşık 1.500 oyuna yeter.**

### Projeyi hazırla

Proje klasörüne gir:

```bash
cd ~/Desktop/bilisimbaba
```

Veritabanını oluştur:

```bash
uv run python manage.py migrate
```

### Yönetici hesabı aç

Ödülleri dağıtmak için bir yönetici hesabı gerekiyor:

```bash
uv run python manage.py createsuperuser
```

Kullanıcı adı ve şifre sorar. E-posta alanını boş geçebilirsin.

---

## 2. Etkinlikten önce: deneme

Girişin çalıştığını kontrol et. Bu istek ücretsizdir:

```bash
ant models list
```

Noel Baba'yı gerçek API ile dene. Puanlamayı ve tam oyunları dener, birkaç sent tutar:

```bash
NOEL_LLM=claude uv run python scripts/playtest.py
```

Sonunda `grading: 18/18 as expected` görmen ve cevapların mantıklı olması yeterli.

---

## 3. Oyunu başlat

### Sadece bu bilgisayardan oynanacaksa

```bash
NOEL_LLM=claude ./start.sh
```

Tarayıcıda **http://localhost:8020** adresini aç.

### Telefonlardan da oynanacaksa

Telefonlar ve bilgisayar aynı Wi-Fi ağında olmalı. Önce bilgisayarın ağdaki adresini öğren:

```bash
ipconfig getifaddr en0
```

Çıkan adresi (örneğin `192.168.1.20`) kullanarak oyunu başlat:

```bash
NOEL_LLM=claude NOEL_HOSTS=192.168.1.20 ./start.sh
```

Telefonlarda **http://192.168.1.20:8020** adresini aç.

### Önemli notlar

- Terminal açık kaldığı sürece oyun çalışır. Kapatmak için terminalde `Ctrl + C` tuşlarına bas.
- Oyunu **tek bir terminalde** çalıştır. Mesaj sırası o programın hafızasında tutuluyor.
- Etkinlik sırasında bilgisayarın uyku moduna geçmesin. Gerekirse oyunu `caffeinate -i` ile başlat:

```bash
NOEL_LLM=claude caffeinate -i ./start.sh
```

---

## 4. Etkinlik sırasında

- Her öğrenci **bir kez** oynar. Oyuna başlarken ad ve öğrenci numarası girilir.
- Bir oyun en fazla 8 mesaj ve 7 dakika sürer.
- Noel Baba'nın cevabı genelde 2–4 saniyede gelir.
- API'ye ulaşılamazsa (internet kesilirse, kredi biterse) oyuncunun mesaj hakkı geri verilir. Sorun çözülünce kaldığı yerden devam eder.

### Yönetici paneli

**http://localhost:8020/admin/** adresinden, oluşturduğun yönetici hesabıyla gir. Başlangıç ekranındaki **Yönetici paneli** bağlantısı da oraya götürür.

- **Demo oyun:** Yönetici hesabıyla giriş yaptıktan sonra başlangıç ekranında **Demo oyun başlat** düğmesi görünür. Ad ve numara istemez, istediğin kadar başlatabilirsin. Demo oyunlar sıralamaya girmez ve panelde en altta, **demo** işaretiyle listelenir. Oyunculara demo düğmesi görünmez.

- **Ödüller:** Oyunlar sıralamaya göre listelenir. İlk üç satır kazananlardır. **hide from ranking** işaretli olanları atla. Öğrenci numarasını kartından kontrol et ve **prize given** kutusunu işaretle.
- **Bozulan oyun:** Birinin oyunu bir hata yüzünden bozulduysa ve yeniden oynamayı hak ediyorsa, oyununu sil.
- **Kaba bir isim:** Sıralamadan kaldırmak için **hide from ranking** kutusunu işaretle.
- **Yedek al:** Oyun listesinin üstündeki **Yedek al (JSON)** düğmesi bütün oyunları konuşmalarıyla birlikte tek bir dosyaya indirir. Etkinlik sırasında arada bir, mutlaka da kapatmadan önce yedek al. **Tablo olarak indir (CSV)** aynı listeyi Excel'de açılacak şekilde indirir, ama geri yüklemek için JSON dosyası gerekir.
- **Yedekten geri yükle:** JSON dosyasını seç. Yalnızca eksik oyunlar eklenir. Zaten olan bir oyuna ya da başka bir oyunda kayıtlı öğrenci numarasına dokunulmaz, bu yüzden eski bir yedek yeni verileri silmez.

---

## 5. Etkinlikten sonra

İsimler, öğrenci numaraları ve konuşmalar bu bilgisayardaki `db.sqlite3` dosyasında duruyor. Ödüller dağıtıldıktan sonra dosyayı sil. İndirdiğin yedek dosyalarında da aynı bilgiler var, onları da sil:

```bash
rm db.sqlite3
```

---

## Sorun giderme

| Ne oluyor | Ne yapmalı |
|---|---|
| `credit balance is too low` | Console'da Billing bölümünden kredi yükle. |
| `401` ya da `invalid_grant` hatası | Girişin süresi dolmuş. `ant auth login` komutunu yeniden çalıştır. |
| Tarayıcı `localhost:...callback` adresinde hata verdi | `ant auth login` o sırada çalışmıyordu. Komutu yeniden çalıştır ve onay verene kadar terminali kapatma. |
| Telefonlar siteyi açamıyor | Aynı Wi-Fi'da olduklarını ve `NOEL_HOSTS` adresinin `ipconfig getifaddr en0` çıktısıyla aynı olduğunu kontrol et. |
| `Address already in use` | Oyun başka bir terminalde zaten açık. Onu kapat ya da `PORT=8021` ile başka bir port kullan. |
| Noel Baba cevap vermiyor | İnterneti kontrol et, sonra `ant models list` ile girişi dene. |

---

## İnternet yoksa: yerel model

İnternet bağlantısı güvenilir değilse Noel Baba bilgisayarda çalışan bir modelle de konuşabilir. Bu durumda hiçbir veri bilgisayardan çıkmaz, ama 16 GB'lık bir M2'de cevaplar 5–15 saniye sürer.

```bash
brew install llama.cpp
```

```bash
llama-server -hf unsloth/Qwen3-8B-GGUF:Q4_K_M --port 8080 --jinja -c 8192
```

Bu terminal açık kalsın. Başka bir terminalde `NOEL_LLM` olmadan başlat:

```bash
./start.sh
```
