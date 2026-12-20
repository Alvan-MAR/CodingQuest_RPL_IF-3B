# Riset, Kurikulum, Gamifikasi, Test Case & Evaluasi Usability — CodingQuest

**Penanggung Jawab:** Kawan Nainggolan (NIM: 3012510706)  
**Peran:** Research, Curriculum, Blockly Sandbox & Testing Lead

---

## 1. Riset Studi Kasus Pembanding
CodingQuest mengadopsi kekuatan utama dari tiga platform edukasi pemrograman visual global:
* **Code.org:** Fokus pada misi berjenjang (*quest*), panduan petunjuk kontekstual (*hint*), dan target efisiensi blok.
* **Scratch:** Antarmuka *drag-and-drop* ramah anak dengan pengelompokan warna blok berdasarkan kategori logika.
* **CodeMonkey:** Pendekatan gamifikasi (skor, 1–3 bintang, *badge*) serta simulasi visual karakter langsung pada arena permainan.

---

## 2. Struktur Kurikulum & Mekanisme Gamifikasi
| Level | Topik | Target Jenjang | Konsep Utama |
| :--- | :--- | :--- | :--- |
| Level 1 | Logika Dasar | SD (7–12 thn) | Urutan perintah (*Sequence*) |
| Level 2 | Perulangan | SD (7–12 thn) | *Loop* (`repeat`) |
| Level 3 | Percabangan | SMP (13–15 thn) | Kondisi logika (*If-Else*) |
| Level 4 | Fungsi | SMP (13–15 thn) | Pembuatan & pemanggilan fungsi |

**Aturan Gamifikasi:**
* **Skor Maksimal:** 250 poin per level.
* **Penilaian Bintang:** 3 bintang (blok <= batas optimal), 2 bintang (blok <= batas maksimal), 1 bintang (selesai melebihi batas optimal).
* **Daily Streak & Badge:** Tercatat otomatis setiap hari pengguna menyelesaikan minimal 1 misi, dan membuka *reward badge* pada pencapaian tertentu.

---

## 3. Skenario Pengujian Fungsional (Test Case)
| ID Test | Level / Fitur | Skenario Uji | Hasil yang Diharapkan | Status |
| :--- | :--- | :--- | :--- | :--- |
| TC-01 | Level 1 (Urutan) | Menyusun `move_forward`, `move_forward`, `jump` lalu klik **Jalankan** | Karakter mencapai bintang, muncul layar Menang, skor 250 & 3 bintang | Siap Uji |
| TC-02 | Level 1 (Gagal) | Menyusun blok kurang dari target lalu klik **Jalankan** | Karakter gagal mencapai tujuan, muncul pesan evaluasi & tombol **Reset** berfungsi | Siap Uji |
| TC-03 | Level 2 (Loop) | Memasukkan `move_forward` ke dalam `repeat 4 times` | Karakter berjalan 4 langkah, validasi `usedBlock('repeat')` terpenuhi | Siap Uji |
| TC-04 | Level 3 (If-Else) | Menggunakan blok `if_obstacle` di depan rintangan | Karakter melompat saat ada rintangan & tidak menabrak | Siap Uji |
| TC-05 | Level 4 (Fungsi) | Mendefinisikan fungsi lalu memanggilnya 2 kali | Karakter menyelesaikan rute sesuai definisi fungsi | Siap Uji |
| TC-06 | Tombol Hint | Menekan tombol **Petunjuk** saat berada di arena | Muncul panduan langkah sesuai level aktif | Siap Uji |

---

## 4. Instrumen Evaluasi Usability (SUS)
Menggunakan metode **System Usability Scale (SUS)** dengan skala 1 (Sangat Tidak Setuju) sampai 5 (Sangat Setuju). **Target Skor Minimal: 80.**
1. Saya merasa akan sering menggunakan CodingQuest untuk belajar logika pemrograman.
2. Saya merasa platform CodingQuest terlalu rumit untuk digunakan. *(negatif)*
3. Saya merasa CodingQuest mudah digunakan.
4. Saya merasa membutuhkan bantuan orang teknis untuk bisa menggunakan CodingQuest. *(negatif)*
5. Saya merasa berbagai fitur (blok kode, simulasi, hint) terintegrasi dengan baik.
6. Saya merasa terlalu banyak ketidakkonsistenan pada tampilan CodingQuest. *(negatif)*
7. Saya yakin siswa SD/SMP dapat belajar menggunakan CodingQuest dengan cepat.
8. Saya merasa tampilan blok drag-and-drop membingungkan saat digunakan. *(negatif)*
9. Saya merasa percaya diri saat menyusun blok dan menjalankan simulasi di CodingQuest.
10. Saya perlu mempelajari banyak hal sebelum bisa mulai bermain di CodingQuest. *(negatif)*s