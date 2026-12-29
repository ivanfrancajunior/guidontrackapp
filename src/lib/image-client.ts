/**
 * Redimensiona a imagem no navegador antes de enviar ao servidor:
 * lado maior até `maxLado`, fundo branco e saída JPEG.
 */
export async function redimensionarImagem(
  file: File,
  maxLado = 1600,
  qualidade = 0.82,
): Promise<Blob> {
  let fonte: ImageBitmap | HTMLImageElement;
  if (typeof createImageBitmap === 'function') {
    fonte = await createImageBitmap(file);
  } else {
    fonte = await carregarViaImg(file);
  }

  const larguraOriginal = fonte.width;
  const alturaOriginal = fonte.height;
  const escala = Math.min(1, maxLado / Math.max(larguraOriginal, alturaOriginal));
  const largura = Math.max(1, Math.round(larguraOriginal * escala));
  const altura = Math.max(1, Math.round(alturaOriginal * escala));

  const canvas = document.createElement('canvas');
  canvas.width = largura;
  canvas.height = altura;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Não foi possível processar a imagem neste navegador.');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, largura, altura);
  ctx.drawImage(fonte, 0, 0, largura, altura);
  if ('close' in fonte) fonte.close();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', qualidade),
  );
  if (!blob) throw new Error('Não foi possível converter a imagem.');
  return blob;
}

function carregarViaImg(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Arquivo de imagem inválido.'));
    };
    img.src = url;
  });
}
