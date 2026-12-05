# 🚀 Panduan Hosting SIPERU YARSI (`siperu.yarsi.ac.id`)

Dokumen ini menjelaskan arsitektur environment dan tata cara deployment SIPERU YARSI ke server produksi/hosting tanpa perlu ganti-ganti konfigurasi manual.

---

## 📁 Struktur Environment (Local vs Production)

Sistem telah dikonfigurasi agar **berjalan otomatis**:
- Saat Anda menjalankan di komputer lokal (`npm run dev`), sistem otomatis memakai environment **Development / Localhost**.
- Saat Anda build dan jalankan di hosting (`npm run build` & `npm run start`), sistem otomatis memakai environment **Production** (`siperu.yarsi.ac.id`).

### 1. Frontend (Next.js - Root Directory)
| File | Kegunaan | Kapan Aktif? |
| :--- | :--- | :--- |
| `.env.development` | Konfigurasi local (`localhost:3000`, API `localhost:4000/api`) | Otomatis saat `npm run dev` |
| `.env.production` | Konfigurasi hosting domain `https://siperu.yarsi.ac.id` | Otomatis saat `npm run build` & `npm run start` |
| `.env.local` | Override lokal opsional (diabaikan oleh git) | Aktif di mesin lokal Anda |
| `.env.example` | Template dokumentasi variabel | Referensi tim / server baru |

### 2. Backend (NestJS - `backend/`)
| File | Kegunaan | Kapan Aktif? |
| :--- | :--- | :--- |
| `backend/.env.development` | Konfigurasi local (DB localhost, port 4000, CORS dev) | Otomatis saat `NODE_ENV=development` |
| `backend/.env.production` | Konfigurasi hosting (`siperu.yarsi.ac.id`, CORS prod) | Otomatis saat `NODE_ENV=production` |
| `backend/.env` | Konfigurasi aktif lokal default untuk Prisma & NestJS | Diabaikan oleh git |
| `backend/.env.example` | Template variabel backend | Referensi server |

---

## 🛠️ Checklist Sebelum Deploy ke Hosting

Di server VPS (misal Ubuntu 22.04 / Debian):

1. **Database PostgreSQL**:
   Pastikan PostgreSQL terpasang di server. Buat database dan user:
   ```bash
   sudo -u postgres psql
   CREATE DATABASE siperu_yarsi;
   CREATE USER siperu_user WITH ENCRYPTED PASSWORD 'PASSWORD_AMAN_ANDA';
   GRANT ALL PRIVILEGES ON DATABASE siperu_yarsi TO siperu_user;
   \q
   ```

2. **Sesuaikan Kredensial Database & JWT di Server**:
   Di server, Anda cukup membuat/mengisi file `backend/.env` atau `backend/.env.production.local` dengan password DB asli:
   ```env
   DATABASE_URL="postgresql://siperu_user:PASSWORD_AMAN_ANDA@localhost:5432/siperu_yarsi?schema=public"
   JWT_SECRET="KATA_KUNCI_RAHASIA_PANJANG_ACAK_UNTUK_PRODUCTION"
   ```

3. **Migrasi Database Prisma di Server**:
   ```bash
   cd backend
   npm install
   npx prisma generate
   npx prisma db push
   # (Opsional) seed data awal jika perlu:
   # npm run prisma:seed
   cd ..
   ```

---

## ⚡ Langkah Build & Menjalankan dengan PM2

1. **Install Dependencies & Build Project**:
   ```bash
   # Di root project
   npm install
   npm run build

   # Di folder backend
   cd backend
   npm install
   npm run build
   cd ..
   ```

2. **Jalankan Keduanya Sekaligus Menggunakan PM2**:
   File `ecosystem.config.js` sudah disiapkan di root:
   ```bash
   # Install PM2 jika belum ada
   npm install -g pm2

   # Jalankan frontend & backend
   pm2 start ecosystem.config.js

   # Pastikan auto-start saat VPS restart
   pm2 save
   pm2 startup
   ```

3. **Cek Status & Log**:
   ```bash
   pm2 status
   pm2 logs siperu-frontend
   pm2 logs siperu-backend
   ```

---

## 🌐 Arsitektur Satu Pintu: Unified Port 443 & Reverse Proxy

Semua layanan (Frontend & Backend) disatukan pada **satu port publik tunggal: Port 443 (HTTPS)**. Pengguna maupun aplikasi tidak perlu mengakses port 3000 atau port 4000 dari luar.

Pembedaan layanan dilakukan murni berdasarkan **alamat URL (Path-based Routing)**:

| Layanan | Alamat URL Publik (Port 443) | Target Internal VPS | Keterangan |
| :--- | :--- | :--- | :--- |
| **Frontend Web** | `https://siperu.yarsi.ac.id/` | `http://127.0.0.1:3000` | Antarmuka Next.js (Login, Dashboard, Form, dsb.) |
| **Backend REST API** | `https://siperu.yarsi.ac.id/api/` | `http://127.0.0.1:4000/api/` | Engine NestJS (Auth, Bookings, Rooms, Users, dsb.) |
| **Static Uploads** | `https://siperu.yarsi.ac.id/uploads/` | `http://127.0.0.1:4000/uploads/` | File dokumen lampiran & bukti persetujuan |

```
                       INTERNET / BROWSER PENGGUNA
                                   │
               Semua akses hanya lewat PORT 443 (HTTPS)
                                   │
                                   ▼
          ┌──────────────────────────────────────────────────┐
          │         NGINX REVERSE PROXY (PORT 443)           │
          │             Domain: siperu.yarsi.ac.id           │
          └────────────────────────┬─────────────────────────┘
                                   │
              Pemisahan Berdasarkan Alamat URL (Path):
                                   │
          ┌────────────────────────┼────────────────────────┐
          │ URL: /api/*            │ URL: /uploads/*        │ URL: /* (Web App)
          ▼                        ▼                        ▼
┌──────────────────┐     ┌──────────────────┐     ┌──────────────────┐
│  Backend NestJS  │     │ Storage Uploads  │     │ Frontend Next.js │
│  127.0.0.1:4000  │     │ 127.0.0.1:4000   │     │ 127.0.0.1:3000   │
└──────────────────┘     └──────────────────┘     └──────────────────┘
```

> [!NOTE]
> **Keuntungan Arsitektur Ini:**
> 1. **Zero CORS Issue**: Karena Frontend dan API berjalan di domain yang sama (`siperu.yarsi.ac.id`) dan port yang sama (443), browser memperlakukannya sebagai *Same-Origin*.
> 2. **Keamanan Maksimal**: Port 3000 & 4000 ditutup rapat di firewall server. Hanya port 443 (dan 80 untuk redirect) yang dibuka ke publik.
> 3. **Tampilan URL Bersih**: URL pengguna tidak ada embel-embel `:3000` atau `:4000`.

---

## 🛠️ Konfigurasi Lengkap Nginx (`siperu.yarsi.ac.id`)

File template siap pakai juga tersedia di: [`docs/siperu.yarsi.ac.id.conf`](file:///c:/Users/Pongo/Herd/peminjamanruang/docs/siperu.yarsi.ac.id.conf).

Salin konfigurasi berikut ke server VPS Anda di `/etc/nginx/sites-available/siperu.yarsi.ac.id`:

```nginx
# 1. HTTP Server Block (Port 80) -> Redirect Otomatis ke HTTPS Port 443
server {
    listen 80;
    listen [::]:80;
    server_name siperu.yarsi.ac.id;

    # Redirect seluruh trafik HTTP biasa ke HTTPS (Port 443)
    return 301 https://$host$request_uri;
}

# 2. HTTPS Server Block (Port 443) - Gerbang Utama Terpadu (Unified Gateway)
server {
    listen 443 ssl http2;
    listen [::]:443 ssl http2;
    server_name siperu.yarsi.ac.id;

    # Sertifikat SSL Let's Encrypt (dihasilkan oleh certbot)
    ssl_certificate /etc/letsencrypt/live/siperu.yarsi.ac.id/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/siperu.yarsi.ac.id/privkey.pem;

    # Konfigurasi Keamanan Protokol & Cipher SSL/TLS
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers HIGH:!aNULL:!MD5;
    ssl_prefer_server_ciphers on;
    ssl_session_cache shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_session_tickets off;

    # Batas ukuran upload dokumen lampiran (proposal, surat izin, dsb)
    client_max_body_size 25M;

    # Security Headers Tambahan
    add_header X-Content-Type-Options "nosniff" always;
    add_header X-XSS-Protection "1; mode=block" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    # --------------------------------------------------------------------------
    # A. BACKEND API ROUTING (/api/ -> NestJS Port 4000)
    # --------------------------------------------------------------------------
    location /api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;

        # WebSocket & Upgrade Header Support
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';

        # Forwarding Headers Asli Pengunjung
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # Timeout settings untuk endpoint query berat
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Fallback backward-compatibility jika ada request lama ke /backend-api/
    location /backend-api/ {
        proxy_pass http://127.0.0.1:4000/api/;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    # --------------------------------------------------------------------------
    # B. STATIC STORAGE UPLOADS (/uploads/ -> NestJS Storage Port 4000)
    # --------------------------------------------------------------------------
    location /uploads/ {
        proxy_pass http://127.0.0.1:4000/uploads/;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Cache file statis di browser untuk performa cepat
        expires 7d;
        add_header Cache-Control "public, max-age=604800, immutable";
    }

    # --------------------------------------------------------------------------
    # C. FRONTEND ROUTING (/ -> Next.js Port 3000)
    # --------------------------------------------------------------------------
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';

        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### Cara Pasang SSL Otomatis & Aktifkan Nginx di Server:

1. **Buat file konfigurasi awal & pasang symlink**:
   ```bash
   sudo cp docs/siperu.yarsi.ac.id.conf /etc/nginx/sites-available/siperu.yarsi.ac.id
   sudo ln -s /etc/nginx/sites-available/siperu.yarsi.ac.id /etc/nginx/sites-enabled/
   ```

2. **Dapatkan Sertifikat SSL Gratis (Let's Encrypt / Certbot)**:
   ```bash
   # Install certbot jika belum ada
   sudo apt update && sudo apt install -y certbot python3-certbot-nginx

   # Generate & install sertifikat SSL otomatis ke Nginx
   sudo certbot --nginx -d siperu.yarsi.ac.id
   ```

3. **Uji Konfigurasi & Reload Nginx**:
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```

---

## 🔒 Konfigurasi Keamanan Firewall (UFW)

Pastikan port aplikasi internal (`3000` & `4000`) **TIDAK dibuka** ke internet. Hanya buka port `80` (HTTP) dan `443` (HTTPS):

```bash
# Buka hanya port web standar dan SSH
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp

# Pastikan port 3000 dan 4000 diblokir dari luar (default policy UFW deny incoming)
sudo ufw deny 3000
sudo ufw deny 4000

# Aktifkan UFW
sudo ufw enable
sudo ufw status verbose
```

---

## 💡 Ringkasan Praktis:
- **Di komputer lokal**: Cukup `npm run dev` atau double-click `jalanin-web.bat`. Otomatis jalan di mode lokal (`localhost:3000` & `localhost:4000`), rewrite Next.js otomatis meneruskan `/api/*` ke backend tanpa CORS.
- **Di server hosting**:
  - Port backend dan frontend **disatukan di Port 443**.
  - Pembedaan murni di alamat URL:
    - Frontend Web: `https://siperu.yarsi.ac.id/`
    - Backend REST API: `https://siperu.yarsi.ac.id/api/`
    - Static Files: `https://siperu.yarsi.ac.id/uploads/`
  - Internal Next.js (`:3000`) dan NestJS (`:4000`) berjalan di loopback `127.0.0.1` via PM2 (`pm2 start ecosystem.config.js`).
- **Tidak perlu lagi ganti file konfigurasi atau ubah URL manual!**
