# ezdoc

İnternet bağlantısı gerektirmeyen, yerel dökümanlarını yapay zeka ile okuyup sorgulayabileceğin CLI aracı.

Markdown, HTML ve PDF dökümanlarını indeksle, doğal dilde soru sor. Her şey yerel olarak [Ollama](https://ollama.com) + [ChromaDB](https://www.trychroma.com/) ile çalışır.

## Gereksinimler

- [Ollama](https://ollama.com) yerel olarak çalışıyor olmalı (`ollama serve`)
- [ChromaDB](https://www.trychroma.com/) 8000 portunda çalışıyor olmalı
- Node.js >= 20

Gerekli modelleri indir:

```bash
ollama pull llama3              # veya istediğin herhangi bir sohbet modeli
ollama pull nomic-embed-text    # embedding modeli
```

ChromaDB'yi başlat:

```bash
chroma run --path ./chroma-data
# veya uvx ile:
uvx --from chromadb chroma run --path ./chroma-data --port 8000
```

## Kurulum

### Hızlı kurulum (önerilen)

```bash
git clone https://github.com/aqwozsky/ezdoc.git
cd ezdoc
./install.sh
```

Bu script:
- Node.js >= 20 ve npm kontrolü yapar
- Bağımlılıkları kurar ve projeyi derler
- `~/.local/share/ezdoc` dizinine kurar
- `~/.local/bin` altında `ezdoc` komutunu oluşturur

Eğer `~/.local/bin` PATH'inde yoksa, `~/.zshrc` veya `~/.bashrc` dosyana ekle:

```bash
export PATH="$HOME/.local/bin:$PATH"
```

Sonra: `source ~/.zshrc`

### npm ile kurulum

```bash
npm install -g github:aqwozsky/ezdoc
```

Repo'yu klonlar ve `prepare` script'i ile otomatik derler.

### Manuel kurulum

```bash
git clone https://github.com/aqwozsky/ezdoc.git
cd ezdoc
npm install
npm run build
npm link                    # `ezdoc` komutunu global yapar
```

### Kurulum sonrası

```bash
ezdoc install               # config dizini ve varsayılan ayarları oluşturur
```

### Kaldırma

```bash
# install.sh ile kurulduysa:
rm -rf ~/.local/share/ezdoc ~/.local/bin/ezdoc

# npm ile kurulduysa:
npm uninstall -g ezdoc

# Kullanıcı verilerini sil (indeks, config, hafıza):
rm -rf ~/.ezdoc ~/.config/.ezdoc
```

## Hızlı Başlangıç

```bash
# 1. Dökümanlarını indeksle
ezdoc init --path ~/dokumanlarim

# 2. Soru sor
ezdoc ask "Kimlik doğrulama sistemi nasıl yapılandırılır?"

# 3. Tek dosya ekle
ezdoc add ~/dokumanlarim/yeni-sayfa.md

# 4. Farklı model ile sor
ezdoc ask "Mimariyi açıkla" --model mistral
```

## Komutlar

| Komut | Açıklama |
|-------|----------|
| `ezdoc init --path <dizin> [--force]` | Döküman dizinini indeksle |
| `ezdoc ask <soru> [--model <isim>]` | Soru sor, isteğe bağlı model seç |
| `ezdoc add <dosya>` | Tek dosyayı indekse ekle |
| `ezdoc install` | Config dizini ve varsayılan ayarları oluştur |
| `ezdoc index status` | Koleksiyon adı, chunk sayısı, döküman yolunu göster |
| `ezdoc index rebuild` | İndeksi sıfırdan yeniden oluştur |
| `ezdoc memory list` | Konuşma geçmişini göster |
| `ezdoc memory clear` | Tüm konuşma geçmişini temizle |
| `ezdoc config` | Mevcut ayarları göster |
| `ezdoc config --set anahtar=deger` | Ayar güncelle |

## Özellikler

- **Tamamen çevrimdışı** — her şey bilgisayarında çalışır, veriler dışarı çıkmaz
- **RAG pipeline** — gömü → getir → üret → kaynak göster
- **Akışlı cevaplar** — Ollama'dan token token çıktı
- **Çoklu format** — Markdown, PDF, HTML desteği
- **Kalıcı hafıza** — konuşma geçmişi diske kaydedilir
- **Model override** — sorgu başına `--model` bayrağı
- **Model doğrulama** — model Ollama'da yüklü değilse uyarı
- **Anlamsal parçalama** — cümle bazlı, örtüşmeli bölme
- **Yapılandırılabilir** — 11 ayar, `ezdoc config` ile

## Yapılandırma

```bash
ezdoc config           # tüm ayarları göster
ezdoc config --set model=mistral
ezdoc config --set chromaDbUrl=http://192.168.1.50:8000
```

| Anahtar | Varsayılan | Açıklama |
|---------|-----------|----------|
| `model` | `llama3` | Ollama sohbet modeli |
| `embedModel` | `nomic-embed-text` | Ollama embedding modeli |
| `chunkSize` | `1024` | Parça başına maksimum karakter |
| `chunkOverlap` | `200` | Parçalar arası örtüşme |
| `embeddingConcurrency` | `2` | Paralel embedding isteği |
| `topK` | `8` | Sorgu başına getirilen parça sayısı |
| `ChromaDbUrl` | `http://localhost:8000` | ChromaDB sunucu adresi |
| `ollamaHost` | `http://localhost:11434` | Ollama sunucu adresi |
| `memoryPath` | `~/.ezdoc/memory.json` | Konuşma geçmişi dosyası |
| `docsPath` | `init` ile belirlenir | İndekslenen dökümanların yolu |

Config dosyası: `~/.ezdoc/config.json`

## Desteklenen Dosya Formatları

| Format | Uzantı |
|--------|--------|
| Markdown | `.md` |
| PDF | `.pdf` |
| HTML | `.html` |

## Nasıl Çalışır?

```
Dökümanların (.md / .html / .pdf)
        │
        ▼
   Parçalama (cümle bazlı, örtüşmeli)
        │
        ▼
   Embedding (Ollama + nomic-embed-text)
        │
        ▼
   ChromaDB vektör deposu
        │
        ▼
   Soru → gömü → en alakalı K parça → LLM cevap üretir
```

- **Parçalama**: Cümle sınırı farkında, ayarlanabilir örtüşme. Büyük parçalar kelime seviyesinde bölünür.
- **Getirme**: Vektör indeksi üzerinde kosinüs benzerliği araması.
- **Üretim**: Bağlam sistem prompt'una eklenir. LLM yalnızca verilen dökümana dayalı cevap verir.

## Teknoloji Yığını

- TypeScript (strict mod, ESM)
- [Commander.js](https://github.com/tj/commander.js) — CLI çerçevesi
- [Ollama JS](https://github.com/ollama/ollama-js) — yerel LLM + embedding
- [ChromaDB](https://www.trychroma.com/) — vektör veritabanı
- [pdfjs-dist](https://github.com/mozilla/pdf.js) — PDF metin çıkarma
- [chalk](https://github.com/chalk/chalk) — terminal renkleri
- [ora](https://github.com/sindresorhus/ora) — spinner

## Lisans

MIT
