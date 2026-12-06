import { diaLocal } from '../utils/fechas';
/** Datos que carga el vendedor en el modal "Presupuesto personalizado". */
export type DatosPresupuesto = {
  cliente: string;
  telefono?: string;
  vendedor: string;
  empresa: string;
  vehiculo: string;
  valor: string;
  anticipo?: string;
  cuota1?: string;
  cuotas: { tramo: string; valor: string }[];
  adjudicacion?: string;
  usado?: { modelo?: string; anio?: string; kilometros?: string; valor?: string };
  observaciones?: string;
  /** Imágenes del 0km (data URL) y captura del cotizador de usados. */
  imagenes: string[];
  imagenCotizador?: string;
};

const MARGEN = 15;
const ANCHO = 210 - MARGEN * 2;
const ALTO_PAGINA = 297;

function formatoImagen(dataUrl: string): 'PNG' | 'JPEG' | 'WEBP' {
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  if (dataUrl.startsWith('data:image/webp')) return 'WEBP';
  return 'JPEG';
}

function medidas(dataUrl: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => reject(new Error('No se pudo leer una de las imágenes'));
    img.src = dataUrl;
  });
}

function nombreArchivo(cliente: string): string {
  const limpio = cliente
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').toLowerCase() || 'cliente';
  return `presupuesto_${limpio}_${diaLocal()}.pdf`;
}

/**
 * Arma el PDF del presupuesto con texto real (se puede copiar y buscar) y lo descarga.
 * No captura la pantalla: funciona igual en el celular.
 */
export async function generarPresupuestoPDF(d: DatosPresupuesto): Promise<void> {
  // jsPDF se carga recién cuando hace falta (no pesa en la carga inicial del CRM)
  const { default: jsPDF } = await import('jspdf');
  const pdf = new jsPDF('p', 'mm', 'a4');
  let y = MARGEN;

  const asegurarLugar = (alto: number) => {
    if (y + alto > ALTO_PAGINA - MARGEN) { pdf.addPage(); y = MARGEN; }
  };
  const titulo = (texto: string) => {
    asegurarLugar(12);
    pdf.setFillColor(230, 238, 255);
    pdf.rect(MARGEN, y, ANCHO, 8, 'F');
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(11); pdf.setTextColor(20, 40, 110);
    pdf.text(texto, MARGEN + 2, y + 5.5);
    y += 11;
  };
  const fila = (etiqueta: string, valor?: string) => {
    if (!valor || !valor.trim()) return;
    const lineas = pdf.splitTextToSize(valor.trim(), ANCHO - 60) as string[];
    asegurarLugar(lineas.length * 5 + 2);
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(10); pdf.setTextColor(60, 60, 60);
    pdf.text(etiqueta, MARGEN, y);
    pdf.setFont('helvetica', 'normal'); pdf.setTextColor(20, 20, 20);
    pdf.text(lineas, MARGEN + 60, y);
    y += lineas.length * 5 + 2;
  };
  const imagen = async (dataUrl: string, anchoMax: number, altoMax: number, x = MARGEN) => {
    const { w, h } = await medidas(dataUrl);
    const escala = Math.min(anchoMax / w, altoMax / h);
    const iw = w * escala, ih = h * escala;
    asegurarLugar(ih + 4);
    pdf.addImage(dataUrl, formatoImagen(dataUrl), x, y, iw, ih);
    return ih;
  };

  // Encabezado
  pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(20, 20, 20);
  pdf.text('PRESUPUESTO', MARGEN, y + 6);
  pdf.setFontSize(10); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(90, 90, 90);
  pdf.text(d.empresa, 210 - MARGEN, y + 2, { align: 'right' });
  pdf.text(new Date().toLocaleDateString('es-AR'), 210 - MARGEN, y + 7, { align: 'right' });
  y += 14;
  fila('Cliente', d.cliente);
  fila('Teléfono', d.telefono);
  fila('Te atiende', d.vendedor);
  y += 2;

  if (d.imagenes.length) {
    const ancho = (ANCHO - (d.imagenes.length - 1) * 4) / d.imagenes.length;
    let alto = 0;
    for (let i = 0; i < d.imagenes.length; i++) {
      const yAntes = y;
      alto = Math.max(alto, await imagen(d.imagenes[i], ancho, 60, MARGEN + i * (ancho + 4)));
      y = yAntes;
    }
    y += alto + 4;
  }

  titulo('Financiación');
  fila('Vehículo', d.vehiculo);
  fila('Valor', d.valor);
  fila('Anticipo', d.anticipo);
  fila('Suscripción y cuota 1', d.cuota1);
  for (const c of d.cuotas) fila(`Cuotas ${c.tramo}`, c.valor);
  fila('Adjudicación asegurada', d.adjudicacion);

  const u = d.usado || {};
  if (u.modelo || u.anio || u.kilometros || u.valor || d.imagenCotizador) {
    y += 2;
    titulo('Tu usado');
    fila('Marca y modelo', u.modelo);
    fila('Año', u.anio);
    fila('Kilómetros', u.kilometros);
    fila('Valor estimado', u.valor);
    if (d.imagenCotizador) { y += await imagen(d.imagenCotizador, ANCHO, 90) + 4; }
  }

  if (d.observaciones?.trim()) {
    y += 2;
    titulo('Observaciones');
    const lineas = pdf.splitTextToSize(d.observaciones.trim(), ANCHO) as string[];
    asegurarLugar(lineas.length * 5);
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10); pdf.setTextColor(20, 20, 20);
    pdf.text(lineas, MARGEN, y);
    y += lineas.length * 5 + 2;
  }

  y += 4;
  const avisos = [
    'Promoción válida por 72 horas desde que recibiste este presupuesto.',
    'Si tenés un usado, pedí que lo coticen e incluyan en este presupuesto: si no está incluido no se toma para la entrega.',
  ];
  pdf.setFontSize(9); pdf.setTextColor(110, 90, 0);
  for (const a of avisos) {
    const lineas = pdf.splitTextToSize(a, ANCHO) as string[];
    asegurarLugar(lineas.length * 4.5 + 1);
    pdf.text(lineas, MARGEN, y);
    y += lineas.length * 4.5 + 1;
  }

  pdf.save(nombreArchivo(d.cliente));
}
