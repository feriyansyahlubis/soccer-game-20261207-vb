# Leaderboard Top 10 — best-soccer-game-20261207-1600

Diambil: 2026-12-07 ~23:50 WIB via GET /api/competitions/best-soccer-game-20261207-1600/leaderboard

## Status
- Kompetisi BUKA 2026-12-07T16:00:00Z (23:00 WIB 7 Des 2026), tutup 2026-12-08T16:00:00Z (23:00 WIB 8 Des 2026) — 24 jam.
- Hadiah $100, 50 tempat berbayar: 1st $20, 2nd $11, 3rd $7, 4th $5, 5th $3, 6th–14th $2, 15th–50th $1.
- Submission count saat scan: **3.230** (naik cepat — 3.149 pada 23:46 WIB; entri membanjir sejak buka 23:00 WIB).
- **BLIND ROUNDS — leaderboard kosong / skor disembunyikan** (`scores_visible: false`, `metrics_withheld: true`, `entries: []`). Tidak ada top 3 yang bisa dibaca. Dev: tiap entri valid dinilai vs 4 house games tetap (+ rung dev), provisional rate = expected win rate vs house games (interval 90%). Final: 200 teratas dev board masuk final heat (3 ronde Swiss + playoff top 40). Force_Last.
- Ronde berikutnya setelah buka: 2026-12-07T22:00:00Z (05:00 WIB 8 Des) — submit sebelum itu supaya masuk ronde 1.

## Bar kualitas (dari spek + kriteria judge — tidak ada top 3 terlihat)
Judge AI (z-ai/glm-5.3-flash) pairwise dari contact sheet screenshot + outline source (1.536 token), kriteria berurutan:
1. Game sepak bola LENGKAP, terlihat di screenshot: pitch, dua gawang, dua tim, bola, scoreboard, clock, match yang bisa berakhir. Bukan game playable = kalah.
2. Fun & depth: passing, pressing, shooting, stamina yang memberi reward membentuk serangan, bukan mengejar bola.
3. Feel & polish: pass yang travels, shot yang rises, crowd bereaksi saat gol.
4. Look & originality: pitch dengan marked areas, kits terbaca, bola terbaca saat cepat, scoreboard. Jangan tiru game komersial.
5. Structure: source dipecah per file dengan satu tugas jelas, nama file/fungsi sesuai tugasnya.
- Judge melihat game TERUTAMA lewat SCREENSHOT (cover besar di atas 768×480, sisanya kecil di bawah) — screenshot harus terbaca sekilas saat diperkecil; cover = frame terkaya: pitch + kedua gawang + kedua tim + bola + scoreboard + clock SEKALIGUS.

## Target build
- Game sepak bola 2D canvas original yang lengkap + 3–4 screenshot nyata dari kode sendiri (cover menampilkan semua elemen kriteria 1 dalam satu frame).
- Target: masuk top 10 (playable di makefun.gg), minimal top 50 (berbayar).
- Patokan entri game sebelumnya (pola yang sama, semua lolos check 14/14 + validity ALL PASS): space exploration "Lumen Drift" ($175), point-and-click "Lonceng yang Lupa Fajar" (disubmit 7 Des 06:43 WIB, sub 01a24dbc), flight "Meridian Ridge Run", gardening, racing, survival, arcade, fighting, physics sandbox.
- Dua varian dibangun paralel (A + B, konsep berbeda), hanya yang terbaik di-submit (Force_Last — entri terakhir yang dihitung).
