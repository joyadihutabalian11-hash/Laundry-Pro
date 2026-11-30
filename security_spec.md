# Security Specification — LaundryPro

## 1. Data Invariants
1. **Owner Bootstrap & Role Integrity**: Pengguna baru yang login lewat Google tidak boleh menetapkan perannya sendiri menjadi `owner`, `admin`, `kasir`, `produksi`, atau `kurir`. Hanya email Owner bootstrap (`joyadihutabalian11@gmail.com` dengan `email_verified == true`) yang otomatis menjadi `owner` berstatus `approved`. Pengguna lain wajib dibuat dengan `role: "pending"` dan `status: "pending"`.
2. **PII Isolation & Public Check Separation**: Koleksi publik `/publicOrderStatus/{token}` TIDAK BOLEH menyimpan nama pelanggan, nomor HP, alamat, atau catatan internal. Dokumen hanya dapat dibaca melalui `get` menggunakan token acak 24 karakter (`list` dilarang keras agar token tidak dapat dienumerasi).
3. **Referential & Immutable Integrity**: Order wajib memiliki `createdByUid == request.auth.uid` saat dibuat, serta `createdAt == request.time`. Field `createdAt`, `createdByUid`, `invoiceNumber`, dan `publicToken` bersifat immutable setelah dibuat.
4. **Role-Based Mutation Boundaries**:
   - `owner` / `admin`: Mengelola layanan, pengaturan toko, pelanggan, dan persetujuan/peran pengguna (`admin` tidak dapat memodifikasi akun `owner`).
   - `kasir`: Membuat order, mengelola pelanggan, mencatat pelunasan/DP, memperbarui status order.
   - `produksi` & `kurir`: Hanya dapat memperbarui `status`, `notes`, dan `updatedAt` pada order (tidak dapat mengubah harga, item, atau menghapus order).
5. **Terminal State Protection**: Order yang sudah berstatus `Selesai` hanya dapat dikoreksi oleh `owner` atau `admin`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Self-Role Escalation**: User non-owner membuat `/users/{uid}` dengan `role: "owner"`, `status: "approved"`.
2. **Shadow Field Injection**: Payload order valid ditambah field liar `isFree: true`.
3. **Unverified Email Spoof**: Token dengan `email: "joyadihutabalian11@gmail.com"` tetapi `email_verified: false`.
4. **Public Collection Enumeration**: Query `list` pada `/publicOrderStatus` tanpa token spesifik.
5. **PII Leak via Public Status**: Menulis field `customerPhone` atau `address` ke `/publicOrderStatus/{token}`.
6. **Customer PII Read by Unapproved User**: User berstatus `pending` membaca `/customers/{customerId}`.
7. **Produksi Price Tampering**: User `produksi` mengubah `totalAmount` atau `paidAmount` pada `/orders/{orderId}`.
8. **ID Poisoning**: Membuat dokumen dengan ID > 128 karakter atau karakter ilegal (`../admin`).
9. **Timestamp Spoofing**: Membuat order dengan `createdAt` mundur 1 tahun (bukan `request.time`).
10. **Terminal State Bypass**: User `kasir` atau `produksi` mengubah order yang sudah `Selesai` kembali menjadi `Diterima`.
11. **Order Identity Hijack**: Membuat order dengan `createdByUid` milik staf lain.
12. **Oversized Base64 DoS**: Mengunggah `conditionPhotoBase64` atau `qrisImageBase64` melebihi batas ukuran blueprint.
