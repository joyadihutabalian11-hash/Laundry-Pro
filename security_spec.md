# Security Specification — LaundryPro (Multi-Tenant Isolation)

## 1. Data Invariants
1. **Strict Tenant Isolation per Gmail Signup**: Setiap pendaftaran Gmail baru otomatis memiliki workspace tenant terisolasi pada `/tenants/{user.uid}` dengan subkoleksi terpisah (`members`, `settings`, `services`, `customers`, `orders`). Pengguna dari tenant lain mendapat `PERMISSION_DENIED` jika mencoba membaca atau menulis ke `/tenants/{otherTenantId}/...`.
2. **Self-Only User Profile & Invite Verification**: `/users/{uid}` hanya boleh dibaca oleh pemilik `uid` tersebut (tidak ada `list` global antar pengguna). Staf hanya bisa bergabung ke tenant orang lain jika terdapat dokumen undangan valid `/invites/{email}` yang cocok dengan `request.auth.token.email` terverifikasi dan `role` pada dokumen anggota cocok dengan undangan.
3. **PII Isolation & Public Check Separation**: Koleksi publik `/publicOrderStatus/{token}` TIDAK BOLEH menyimpan nama pelanggan, nomor HP, alamat, atau catatan internal. Dokumen hanya bisa diakses lewat `get` dengan token acak 24 karakter (`list` dilarang). Pembaruan/penghapusan `publicOrderStatus/{token}` hanya boleh dilakukan oleh staf tenant pemilik `tenantId` tersebut.
4. **Role-Based Mutation Boundaries Inside Tenant**:
   - `owner` / `admin`: Mengelola layanan, pengaturan toko, pelanggan, undangan staf, dan peran anggota tenant.
   - `kasir`: Membuat order, mengelola pelanggan, mencatat pelunasan/DP, memperbarui status order di dalam tenantnya.
   - `produksi` & `kurir`: Hanya memperbarui `status`, `notes`, dan `updatedAt` pada order tenantnya.
5. **Terminal State Protection**: Order berstatus `Selesai` hanya dapat dikoreksi oleh `owner` atau `admin` tenant tersebut.
