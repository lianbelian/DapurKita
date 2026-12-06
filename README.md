# DapurKita — Jurnal Resep

Aplikasi web untuk menyimpan resep pribadi, foto proses dan hasil masakan, serta tautan video atau artikel referensi.

**Demo:** [resepmu-c83fe.web.app](https://resepmu-c83fe.web.app/)

## Fitur

- Daftar dan masuk menggunakan email/kata sandi atau akun Google.
- Tambah, edit, dan hapus resep pribadi.
- Kelompokkan resep berdasarkan kategori serta cari berdasarkan judul atau bahan.
- Simpan foto hasil dan proses masakan.
- Hapus atau batalkan penghapusan foto lama sebelum resep disimpan.
- Tambahkan banyak tautan video dan artikel referensi.
- Lihat foto dalam tampilan detail resep.

## Teknologi

- HTML, CSS, dan JavaScript modular.
- Firebase Authentication untuk autentikasi.
- Cloud Firestore untuk penyimpanan data resep.
- Firebase Hosting untuk publikasi aplikasi.

## Menjalankan secara lokal

1. Pasang dependensi:

   ```bash
   npm install
   ```

2. Jalankan server pengembangan:

   ```bash
   npx vite
   ```

3. Buka alamat lokal yang ditampilkan Vite di browser.

## Deploy ke Firebase Hosting

Pastikan sudah login ke Firebase CLI dan proyek Firebase yang aktif adalah `resepmu-c83fe`, lalu jalankan:

```bash
firebase deploy
```

Konfigurasi Hosting tersedia di `firebase.json`. Konfigurasi Firebase untuk aplikasi saat ini didefinisikan pada `app.js`.

## Berkas yang perlu disimpan di GitHub

Simpan berkas sumber dan konfigurasi berikut:

- `index.html`
- `style.css`
- `app.js`
- `firebase.json`
- `.firebaserc`
- `.gitignore`
- `package.json`
- `package-lock.json`
- `.env.example`
- `README.md`

Jangan unggah `.env`, `node_modules/`, atau `.firebase/`.
