import glob,json,os,re
from collections import OrderedDict
from transformers import AutoTokenizer,AutoModelForSeq2SeqLM

MODEL="facebook/nllb-200-distilled-600M"
WORDS=r"""Provinsi|Wilayah|Ibukota|Ideologi|Ketegangan|Pemberontakan|Referendum|Sangat|Dalam|Hancurkan|Kedutaan|Ratifikasi|Pakta|Perjanjian|Dagang|Aliansi|Hentikan|Kontrak|Panggil|Sekutu|Serang|Serangan|Sanksi|Cabut|Berikan|Tingkatkan|Meminta|Minta|Kirim|Jalin|Putus|Ajukan|Mengerti|Apakah|Anda|membangun|mengajukan|membentuk|memutus|memengaruhi|mengakhiri|mengembalikan|menjalin|menghentikan|mengurangi|menurunkan|meningkatkan|mendukung|memanggil|melawan|menandatangani|menyerang|menganeksasi|merampas|menahan|diproses|berlangsung|tersedia|dibutuhkan|mencukupi|kesalahan|kegagalan|kerugian|sebesar|dari|untuk|atau|dan|dengan|yang|tidak|ada|telah|bisa|dapat|akan|sedang|kemudian|setelah|sebelum|pemerintah|presiden|kementerian|departemen|perdamaian|perang|perbatasan|penawaran|permohonan|kesepakatan|pertahanan|keamanan|kebijakan|ekonomi|moneter|keuangan|budaya|pendidikan|kesehatan|pertanian|perikanan|perdagangan|produksi|pajak|pendapatan|pengeluaran|pinjaman|hutang|stok|beli|jual|impor|ekspor|pasukan|tentara|militer|armada|hancur|ledakan|peluncuran|nuklir|rudal|warga|penduduk|populasi|informasi|detail|pesan|peringatan|notifikasi|kotak|masuk|dibaca|hapus|tandai|tombol|pilihan|opsi|kategori|nama|deskripsi|judul|status|aktif|buka|tutup|simpan|batal|lanjut|kembali|konfirmasi|tindakan|kesuksesan|gagal|berhasil|semua|setiap|harus|saat|waktu|hari|bulan|tahun|nilai|jumlah|daftar|laporan|tanggal|tempat|lokasi|harga|biaya|bonus|hasil|dampak|tujuan|target|tekanan|ketidakpuasan|kekalahan|kemenangan|negara|pembangunan|kesejahteraan|kepuasan|bantuan|rakyat|sedang|mulai|pilih|bangun|lakukan|melalui|berita|acara|program|penelitian|infrastruktur"""
RX=re.compile(r"(?i)(?<![A-Za-zÀ-ỹ])("+WORDS+r")(?![A-Za-zÀ-ỹ])")
PH=re.compile(r"\{[^{}\r\n]+\}")

def leaves(x,p=""):
 if isinstance(x,dict):
  for k,y in x.items():yield from leaves(y,p+"/"+k)
 elif isinstance(x,list):
  for i,y in enumerate(x):yield from leaves(y,p+"/"+str(i))
 else:yield p,x
def setleaf(root,path,value):
 parts=[p for p in path.split("/") if p];x=root
 for p in parts[:-1]:x=x[int(p)] if p.isdigit() else x[p]
 p=parts[-1]
 if p.isdigit():x[int(p)]=value
 else:x[p]=value
def shield(s):
 m={}
 for i,p in enumerate(PH.findall(s)):
  t="TEMPPLACEHOLDER"+str(i)+"END";s=s.replace(p,t);m[t]=p
 return s,m
def restore(s,m):
 for t,p in m.items():s=s.replace(t,p).replace(t.lower(),p)
 return s

loc=OrderedDict()
for vf in sorted(glob.glob("vn/**/*.json",recursive=True)):
 rel=os.path.relpath(vf,"vn").replace("\\","/");inf="id/"+rel
 v=json.load(open(vf,encoding="utf8"));d=json.load(open(inf,encoding="utf8"))
 vl=dict(leaves(v));dl=dict(leaves(d))
 for p,z in vl.items():
  if isinstance(z,str) and isinstance(dl.get(p),str) and RX.search(z):
   loc.setdefault(dl[p],[]).append((vf,p))

sources=list(loc)
if sources:
 tok=AutoTokenizer.from_pretrained(MODEL,src_lang="ind_Latn");mod=AutoModelForSeq2SeqLM.from_pretrained(MODEL);tid=tok.convert_tokens_to_ids("vie_Latn");tr={}
 for start in range(0,len(sources),256):
  batch=sources[start:start+256];ins=[];maps=[]
  for s in batch:
   x,m=shield(s);ins.append(x);maps.append(m)
  enc=tok(ins,return_tensors="pt",padding=True,truncation=True,max_length=512)
  out=mod.generate(**enc,forced_bos_token_id=tid,max_new_tokens=64,num_beams=1)
  dec=tok.batch_decode(out,skip_special_tokens=True)
  for s,r,m in zip(batch,dec,maps):
   r=restore(r,m);sp=PH.findall(s)
   for p in sp:
    if PH.findall(r).count(p)==0:r=r.strip()+" "+p
   for p in set(PH.findall(r))-set(sp):r=r.replace(p,"")
   r=re.sub(r"[ \t]{2,}"," ",r);r=re.sub(r"\s+([,.;:!?])",r"\1",r);tr[s]=r.strip()
 changed=0
 for s,targets in loc.items():
  for vf,p in targets:
   root=json.load(open(vf,encoding="utf8"));setleaf(root,p,tr[s]);changed+=1
   with open(vf,"w",encoding="utf8",newline="\n")as h:json.dump(root,h,ensure_ascii=False,indent=4);h.write("\n")
 print("Unique:",len(sources),"Values:",changed)
