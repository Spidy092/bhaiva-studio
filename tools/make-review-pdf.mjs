import {writeFileSync} from 'node:fs';
import {jsPDF} from 'jspdf';
const doc=new jsPDF({orientation:'landscape',unit:'pt',format:[1000,800],compress:true});
doc.setTextColor('#183c33');doc.setFontSize(28);doc.text('Bhaiva PDF review sample',110,120);
doc.setFontSize(16);doc.text('Synthetic QA example: the reference line below spans 5.50 m.',110,153);
doc.setDrawColor('#1c453c');doc.setLineWidth(2);doc.line(200,390,750,390);doc.line(200,412,750,412);
doc.setDrawColor('#b76d32');doc.line(400,397,400,405);doc.line(490,397,490,405);
doc.setTextColor('#71401b');doc.text('Doorway marks',400,440);doc.setTextColor('#183c33');doc.text('5.50 m reference: use the two ends of the upper wall line',200,350);
writeFileSync(new URL('../public/samples/pdf-review-demo.pdf',import.meta.url),Buffer.from(doc.output('arraybuffer')));
