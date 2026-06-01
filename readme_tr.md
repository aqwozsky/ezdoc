# EZDOC

> İnternet bağlantısı gerektirmeyen, yerel dökümanlarını yapay zeka ile okuyup sorgulayabileceğin CLI aracı.

```bash
ezdoc ask "TypeScript ile enum nasıl oluştururum?"
```

---

## EZDOC Nedir?

EZDOC, bilgisayarında yerel olarak sakladığın dökümanları yerel bir yapay zeka modeli kullanarak sorgulayabilmeni sağlayan bir komut satırı aracıdır. Döküman klasörünü göster, sorunu düz Türkçe yaz, cevabı al — tamamen çevrimdışı.

Sorularını anlamak ve en alakalı belgeleri bulmak için yerel bir LLM (Ollama üzerinden) kullanır. Yalnızca ona verdiğin şeyleri bilen, kişisel bir yapay zeka asistanı gibi düşün.

---

## Özellikler

- **Tamamen çevrimdışı** — her şey kendi bilgisayarında çalışır, veriler dışarı çıkmaz
- **Yerel yapay zeka** — Ollama destekli, `llama3`, `mistral`, `deepseek-coder` gibi modeller çalışır
- **Kalıcı hafıza** — konuşma geçmişi diske kaydedilir, oturumlar arası bağlam korunur
- **Çoklu format desteği** — Markdown (`.md`), PDF ve HTML dosyalarını indeksler
- **Hızlı semantik arama** — yalnızca kelime eşleşmesi değil, vektör tabanlı anlam araması yapar
- **Sade CLI** — sadece yaz ve sor, sorgu başına karmaşık kurulum yok
- **Opsiyonel API modu** — uzak API kullanımına genişletilebilir _(yakında)_

---

## Kurulum

> [Node.js](https://nodejs.org) v18+ ve [Ollama](https://ollama.ai) kurulu olmalıdır.

```bash
npm install -g ezdoc
```

Gerekli Ollama modellerini indir:

```bash
ollama pull llama3
ollama pull nomic-embed-text
```

---

## Hızlı Başlangıç

**1. Döküman klasörünü EZDOC ile başlat:**

```bash
ezdoc init --path ./dokumanlari
```

Bu komut klasördeki tüm `.md`, `.pdf` ve `.html` dosyalarını indeksler. Büyük döküman setleri için (50–100GB) bu işlem biraz zaman alabilir — bir kez yapılır ve kalıcı olarak saklanır.

**2. Soru sor:**

```bash
ezdoc ask "TypeScript ile enum nasıl oluştururum?"
```

**3. Devam sorusu sor (hafıza kalıcıdır):**

```bash
ezdoc ask "Bunun yerine const enum kullanabilir miyim?"
```

EZDOC önceki sorularını ve cevaplarını oturumlar arası hatırlar.

---

## CLI Komutları

| Komut                        | Açıklama                                               |
| ---------------------------- | ------------------------------------------------------ |
| `ezdoc init --path <klasör>` | Döküman klasörünü indeksle                             |
| `ezdoc ask "<soru>"`         | Soru sor                                               |
| `ezdoc memory list`          | Kayıtlı konuşma geçmişini görüntüle                    |
| `ezdoc memory clear`         | Tüm konuşma geçmişini temizle                          |
| `ezdoc index status`         | İndeks bilgisini göster (dosya sayısı, son güncelleme) |
| `ezdoc index rebuild`        | Döküman indeksini sıfırdan yeniden oluştur             |
| `ezdoc config`               | Yapılandırmayı görüntüle veya düzenle                  |

---

## Nasıl Çalışır?

```
Sorunuz
   │
   ▼
[Embedding Modeli]  ──→  Vektör benzerlik araması
                                │
                                ▼
                   [En alakalı döküman parçaları]
                                │
                                ▼
             [Yerel LLM] + [Konuşma Hafızası]
                                │
                                ▼
                            Cevap
```

1. `ezdoc init` çalıştırıldığında, tüm dökümanlar parçalara bölünür ve yerel olarak (ChromaDB ile) vektör gömülerine dönüştürülür.
2. Soru sorduğunda, soru aynı şekilde gömüye çevrilir ve döküman parçalarıyla eşleştirilir.
3. En alakalı parçalar bağlam olarak yerel LLM'e gönderilir.
4. LLM, dökümanlarına dayalı bir cevap üretir.
5. Konuşma ileride kullanılmak üzere diske kaydedilir.

---

## Yapılandırma

EZDOC yapılandırmasını `~/.ezdoc/config.json` dosyasında saklar.

```json
{
  "model": "llama3",
  "embedModel": "nomic-embed-text",
  "chunkSize": 1024,
  "topK": 8,
  "memoryPath": "~/.ezdoc/memory.json",
  "indexPath": "~/.ezdoc/index",
  "apiMode": false
}
```

| Anahtar      | Açıklama                                      | Varsayılan             |
| ------------ | --------------------------------------------- | ---------------------- |
| `model`      | Cevaplar için kullanılacak Ollama modeli      | `llama3`               |
| `embedModel` | Gömü için kullanılacak Ollama modeli          | `nomic-embed-text`     |
| `chunkSize`  | Döküman parçası başına token boyutu           | `1024`                 |
| `topK`       | Sorgu başına getirilen döküman parçası sayısı | `8`                    |
| `memoryPath` | Konuşma geçmişinin kaydedileceği yer          | `~/.ezdoc/memory.json` |
| `apiMode`    | Ollama yerine uzak API kullan                 | `false`                |

---

## Desteklenen Dosya Formatları

| Format   | Uzantı  |
| -------- | ------- |
| Markdown | `.md`   |
| PDF      | `.pdf`  |
| HTML     | `.html` |

Yakında daha fazla format eklenecek.

---

## Hafıza

EZDOC konuşma geçmişini `~/.ezdoc/memory.json` dosyasına kalıcı olarak kaydeder. Bu şu anlama gelir:

- Devam soruları önceki oturumların bağlamını taşır
- Günler sonra kaldığın yerden devam edebilirsin
- İstediğin zaman `ezdoc memory clear` ile temizleyebilirsin

---

## Teknoloji Yığını

| Katman             | Teknoloji                                  |
| ------------------ | ------------------------------------------ |
| Dil                | TypeScript                                 |
| CLI Çerçevesi      | _(Belirlenecek — örn. Commander.js / Ink)_ |
| Yerel LLM          | Ollama                                     |
| Vektör Veritabanı  | ChromaDB                                   |
| Gömü Modeli        | nomic-embed-text                           |
| Döküman Ayrıştırma | format başına özel ayrıştırıcılar          |

---

## Yol Haritası

- [x] RAG pipeline ile temel `ask` komutu
- [x] Kalıcı hafıza (dosya tabanlı)
- [x] Markdown, PDF, HTML desteği
- [ ] Etkileşimli TUI modu
- [ ] `ezdoc chat` — çok turlu konuşma modu
- [ ] Uzak API desteği (OpenAI uyumlu)
- [ ] Özel döküman ayrıştırıcılar için eklenti sistemi
- [ ] İzleme modu — dosyalar değiştiğinde otomatik yeniden indeksleme

---

## Lisans

MIT
