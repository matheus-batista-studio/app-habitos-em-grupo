const LADO = 1280;
const LIMITE = 950_000;

/** Redesenha a imagem do zero e devolve um JPEG novo: some a localização e todo dado embutido. */
export async function refazer(fonte: HTMLVideoElement | ImageBitmap): Promise<Blob> {
  const [w, h] = fonte instanceof HTMLVideoElement ? [fonte.videoWidth, fonte.videoHeight] : [fonte.width, fonte.height];
  if (!w || !h) throw new Error('foto_invalida');
  let lado = LADO;
  for (;;) {
    const escala = Math.min(1, lado / Math.max(w, h));
    const tela = document.createElement('canvas');
    tela.width = Math.round(w * escala);
    tela.height = Math.round(h * escala);
    tela.getContext('2d')!.drawImage(fonte, 0, 0, tela.width, tela.height);
    for (const q of [0.82, 0.65, 0.5]) {
      const b = await new Promise<Blob | null>((r) => tela.toBlob(r, 'image/jpeg', q));
      if (!b || b.type !== 'image/jpeg') throw new Error('foto_invalida');
      if (b.size <= LIMITE) return b;
    }
    lado = Math.round(lado * 0.7);
  }
}
export const refazerArquivo = async (f: File) => {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => { throw new Error('foto_invalida'); });
  try { return await refazer(bmp); } finally { bmp.close(); }
};
