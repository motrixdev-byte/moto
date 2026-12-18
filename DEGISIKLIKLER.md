# MOTRIX – değişiklik özeti

## Marka (index.html, account-commerce.js, pc-beta.js, mobile-runtime.js, menu-workshop.js)
CetinWeb / REVORA MOTO / Revora Moto / REVORA -> Motrix / MOTRIX (başlık, meta, logo alt, diyaloglar, HUD, bisiklet markası,
tabelalar, dosya adı, imza). Dokunulmayanlar: revora.native.*, revora.guest.started, hardcoreRide, #revoraAccount,
#revoraMobileLoading, id="revora41", RevoraNativeAccount, https://revora-moto.test, console.* etiketleri.
NOT: mobile/oyunlogosu.png içindeki logo görseli elle değiştirilmeli.

## Grafik (index.html) – hepsi LITE bayrağı arkasında; ?full=1 ile eski görünüm
- Renderer: antialias:false, kalite tablosuna bağlı pixelRatio (PC), gölge varsayılan kapalı.
- Kalite (#quality): DÜŞÜK / ORTA (varsayılan) / YÜKSEK
  Düşük: dpr .75, gölge yok, sis 150, far 180 | Orta: dpr 1, gölge yok, sis 220, far 240 | Yüksek: dpr min(dpr,1.5), gölge açık, sis 300, far 320
- Sahne: FogExp2 -> THREE.Fog (renk geçişleri korunur), camera.far 240 (kaliteyle değişir).
- Işık: Spot/Point (sokak lambaları, far, stop) kapatıldı; Hemisphere + eski Ambient tek AmbientLight'a katlandı. Ay Directional kaldı.
- Materyal: dünya nesnelerinde Standard -> Lambert (roughness/metalness/normal/bump/env haritaları kaldırıldı),
  vertexColor'lu cephelerde doku/emissive kaldırıldı. Motor, sürücü, egzoz materyalleri DEĞİŞMEDİ.
- Trafik: GLB yerine BoxGeometry + tek InstancedMesh (tekerlek yok, renk instanceColor).
- Fizik: solver.iterations 12 -> 7, world.allowSleep=true; motor ve trafik gövdeleri allowSleep:false.
- Ölçüm: ?gfx=1 ile konsola her 3 sn "[MOTRIX gfx]" (calls, triangles, geometries, textures, lights); window.__gfxReport().

## Bilerek DEĞİŞTİRİLMEYENLER (shader enjeksiyonu / risk)
Islak yol + dağ yolu materyalleri (installWetRoadMaterial, curve55 Standard olanlar), rüzgarlı ağaç materyali, tünel tepe (hill)
materyali Standard kaldı; dağ arazisi yükseklikleri korundu. Menü atölyesinin (menu-workshop.js) ışıkları menüye özel olduğundan kaldı.
