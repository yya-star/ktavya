from qa import *
open_page(sys.argv[1]);focus_window()
for i,n in [(2,'mb-right'),(3,'mb-left'),(4,'mb-fixed'),(5,'gemara'),(6,'sa')]:
 example(i);settle();do("window.print=()=>window.printTest=true;window.printTest=false;__ky.ui.print()");until('window.printTest')
 path='project/evidence/'+n+'.pdf';Path(path).unlink(missing_ok=True);assert print_pdf(path)
 import fitz
 pdf=fitz.open(path);print(n,audit()['pages'],len(pdf),[len(pg.get_text()) for pg in pdf],flush=True)
