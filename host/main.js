// Utilidades de fragmentación
class DataTransmitter {
  constructor(targetWindow, targetOrigin, chunkSize = 100 * 1024) {
    this.targetWindow = targetWindow;
    this.targetOrigin = targetOrigin;
    this.chunkSize = chunkSize;
    this.activeTransfers = new Map();
  }

  // Dividir datos en chunks
  chunkData(data) {
    const jsonString = JSON.stringify(data);
    const totalSize = jsonString.length;
    const chunks = [];
    
    for (let i = 0; i < jsonString.length; i += this.chunkSize) {
      chunks.push(jsonString.slice(i, i + this.chunkSize));
    }
    
    console.log(`📦 Datos fragmentados: ${chunks.length} chunks, ${totalSize} bytes`);
    return { chunks, totalSize, totalChunks: chunks.length };
  }

  // Enviar datos fragmentados con confirmación
  async sendData(data, transferId = null) {
    const id = transferId || `transfer_${Date.now()}_${Math.random()}`;
    const { chunks, totalSize, totalChunks } = this.chunkData(data);
    
    return new Promise((resolve, reject) => {
      this.activeTransfers.set(id, {
        resolve,
        reject,
        chunksSent: 0,
        totalChunks
      });

      // Enviar metadata primero
      this.targetWindow.postMessage({
        type: 'TRANSFER_INIT',
        transferId: id,
        totalChunks,
        totalSize,
        timestamp: Date.now()
      }, this.targetOrigin);

      // Enviar cada chunk
      chunks.forEach((chunk, index) => {
        setTimeout(() => {
          this.targetWindow.postMessage({
            type: 'TRANSFER_CHUNK',
            transferId: id,
            chunkIndex: index,
            chunkData: chunk,
            isLast: index === totalChunks - 1
          }, this.targetOrigin);
          
          console.log(`📤 Enviando chunk ${index + 1}/${totalChunks}`);
        }, index * 10); // Pequeño delay para evitar saturación
      });

      // Timeout de 30 segundos
      setTimeout(() => {
        if (this.activeTransfers.has(id)) {
          this.activeTransfers.delete(id);
          reject(new Error('Transfer timeout'));
        }
      }, 30000);
    });
  }

  // Manejar confirmaciones
  handleConfirmation(event) {
    const { type, transferId, chunkIndex } = event.data;
    
    if (type !== 'CHUNK_CONFIRMED') return;
    
    const transfer = this.activeTransfers.get(transferId);
    if (!transfer) return;

    transfer.chunksSent++;
    console.log(`✅ Chunk ${chunkIndex + 1} confirmado`);

    if (transfer.chunksSent === transfer.totalChunks) {
      console.log('🎉 Transferencia completa');
      transfer.resolve();
      this.activeTransfers.delete(transferId);
    }
  }
}

// Generar datos de prueba (3MB)
function generateLargeDataset(sizeMB = 3) {
  const sizeInBytes = sizeMB * 1024 * 1024; // Convertir MB a bytes
  const baseObject = {
    id: 'dataset_001',
    metadata: {
      created: new Date().toISOString(),
      version: '1.0'
    },
    data: []
  };

  // Cada objeto tiene aproximadamente 500 bytes
  const objectSize = JSON.stringify({ id: 0, value: 'a'.repeat(400) }).length;
  const requiredObjects = Math.floor(sizeInBytes / objectSize);

  for (let i = 0; i < requiredObjects; i++) {
    baseObject.data.push({
      id: i,
      value: 'a'.repeat(400), // 400 caracteres por objeto
      timestamp: Date.now() + i
    });
  }

  const finalSize = JSON.stringify(baseObject).length;
  console.log(`📊 Dataset generado: ${finalSize} bytes (${(finalSize / 1024 / 1024).toFixed(2)} MB)`);
  
  return baseObject;
}

// Inicialización
let transmitter = null;

window.addEventListener('DOMContentLoaded', () => {
  const iframe = document.getElementById('miIframe');
  
  // Esperar a que el iframe cargue
  iframe.addEventListener('load', () => {
    transmitter = new DataTransmitter(
      iframe.contentWindow,
      'http://localhost:3001' // Origen del iframe
    );
    
    console.log('🚀 Host: Conexión lista para transmitir');
  });
});

// Botón para enviar datos
window.sendDataToIframe = async () => {
  if (!transmitter) {
    alert('Iframe no cargado aún');
    return;
  }

  try {
    const largeData = generateLargeDataset();
    console.log('🔄 Iniciando transferencia...');
    
    const startTime = performance.now();
    await transmitter.sendData(largeData);
    const endTime = performance.now();
    
    console.log(`⏱️ Transferencia completada en ${(endTime - startTime).toFixed(2)} ms`);
  } catch (error) {
    console.error('❌ Error en transferencia:', error);
  }
};

// Función para enviar 5MB
window.generateAndSend5MB = async () => {
  if (!transmitter) return;
  
  try {
    console.log('🔄 Iniciando transferencia de 5MB...');
    const data = generateLargeDataset(5);
    
    console.log(`📊 Enviando dataset de ${(JSON.stringify(data).length / 1024 / 1024).toFixed(2)} MB`);
    const startTime = performance.now();
    await transmitter.sendData(data);
    const endTime = performance.now();
    console.log(`⏱️ Transferencia completada en ${(endTime - startTime).toFixed(2)} ms`);
  } catch (error) {
    console.error('❌ Error en transferencia:', error);
  }
};

// Escuchar confirmaciones del iframe
window.addEventListener('message', (event) => {
  if (event.origin !== 'http://localhost:3001') return;
  
  transmitter?.handleConfirmation(event);
});