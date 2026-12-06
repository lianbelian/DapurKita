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
- Bagikan resep terpilih lewat salin tautan atau langsung ke WhatsApp.
- Tautan `?resep=<id>` bisa dibuka dan dibaca tanpa login; tombol "Simpan ke Dapur Saya" baru muncul setelah masuk, dan proses simpan otomatis dilanjutkan setelah login.

Aturan Firestore disimpan di `firestore.rules` dan sudah terdaftar di `firebase.json`; dokumen `sharedRecipes` bisa dibaca publik, tetapi hanya boleh ditulis oleh pengguna yang masuk.
- Bagikan resep dengan tautan: salin tautan atau kirim langsung ke WhatsApp; pembuka tautan dapat melihat resep tanpa login.
- Simpan resep yang dibagikan ke dapur pribadi anda (tombol menyimpan aktif setelah masuk; saat belum login akan diarahkan masuk terlebih dahulu).

## Teknologi

- HTML, CSS, dan JavaScript modular.
- Firebase Authentication untuk autentikasi.
- Cloud Firestore untuk penyimpanan data resep.
- Firebase Hosting untuk publikasi aplikasi.

## Publikasi resep (baca tanpa login)

Saat resep dibagikan, salinan ringkasnya ditulis ke koleksi Firestore `sharedRecipes` dan dibuka lewat tautan `/?resep=<id>` tanpa login. Untuk itu aturan Firestore (di Firebase Console) perlu mengizinkan baca publik pada `sharedRecipes`, contoh:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /sharedRecipes/{docId} {
      allow read: if true;
      allow create, update: if request.auth != null && request.auth.uid == request.resource.data.ownerUserId;
      allow delete: if request.auth != null && request.auth.uid == resource.data.ownerUserId;
    }
  }
}
```

Koleksi `recipes` tetap hanya terbaca oleh pemiliknya. Tanpa aturan di atas, pembuka tautan akan mendapat gagal memuat resep.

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
- `firestore.rules`
- `README.md`

Jangan unggah `.env`, `node_modules/`, atau `.firebase/`.
