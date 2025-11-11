// Utilidades de recepción
class DataReceiver {
  constructor() {
    this.activeTransfers = new Map();
    //this.onDataReceived = null; // Callback para datos completos
  }

  // Manejar mensajes entrantes
  handleMessage(event) {
    const { type, transferId, totalChunks, totalSize, chunkIndex, chunkData, isLast } = event.data;

    if (type === 'TRANSFER_INIT') {
      this.initTransfer(transferId, totalChunks, totalSize);
      return;
    }

    if (type === 'TRANSFER_CHUNK') {
      this.processChunk(transferId, chunkIndex, chunkData, isLast, event);
    }
  }

  // Inicializar nueva transferencia
  initTransfer(transferId, totalChunks, totalSize) {
    console.log(`📥 Iniciando recepción: ${totalChunks} chunks, ${totalSize} bytes`);
    
    this.activeTransfers.set(transferId, {
      chunks: new Array(totalChunks),
      receivedChunks: 0,
      totalChunks,
      totalSize,
      startTime: performance.now()
    });
  }

  // Procesar cada chunk
  processChunk(transferId, chunkIndex, chunkData, isLast, event) {
    const transfer = this.activeTransfers.get(transferId);
    if (!transfer) {
      console.error('Transferencia no encontrada:', transferId);
      return;
    }

    // Almacenar chunk
    transfer.chunks[chunkIndex] = chunkData;
    transfer.receivedChunks++;

    // Confirmar recepción al host
    event.source.postMessage({
      type: 'CHUNK_CONFIRMED',
      transferId,
      chunkIndex
    }, event.origin);

    console.log(`📥 Chunk ${chunkIndex + 1}/${transfer.totalChunks} recibido`);

    // Si es el último chunk, reconstruir
    if (isLast || transfer.receivedChunks === transfer.totalChunks) {
      this.reconstructData(transferId);
    }
  }

  // Reconstruir datos completos
  reconstructData(transferId) {
    const transfer = this.activeTransfers.get(transferId);
    if (!transfer) return;

    try {
      console.log('🔧 Reconstruyendo datos...');
      
      // Unir todos los chunks
      const completeString = transfer.chunks.join('');
      const parsedData = JSON.parse(completeString);
      
      const endTime = performance.now();
      const duration = endTime - transfer.startTime;
      const sizeMB = (completeString.length / 1024 / 1024).toFixed(2);

      console.log(`✅ Datos reconstruidos: ${sizeMB} MB en ${duration.toFixed(2)} ms`);
      console.log('📊 Velocidad:', `${(sizeMB / (duration / 1000)).toFixed(2)} MB/s`);

      // Notificar al consumidor
      if (this.onDataReceived) {
        this.onDataReceived(parsedData, {
          transferId,
          size: completeString.length,
          duration,
          chunks: transfer.totalChunks
        });
      }

      // Limpiar transferencia
      this.activeTransfers.delete(transferId);

    } catch (error) {
      console.error('❌ Error reconstruyendo datos:', error);
      this.activeTransfers.delete(transferId);
    }
  }

  // Callback cuando se reciban datos completos
  onDataReceived(data, metadata) {
    console.log('🎉 Datos completos recibidos:', data);
    
    // Mostrar en UI
    const output = document.getElementById('output');
    if (!output) return;
    output.innerHTML = `
      <h3>✅ Transferencia Completada</h3>
      <p><strong>ID:</strong> ${metadata.transferId}</p>
      <p><strong>Tamaño:</strong> ${(metadata.size / 1024 / 1024).toFixed(2)} MB</p>
      <p><strong>Chunks:</strong> ${metadata.chunks}</p>
      <p><strong>Tiempo:</strong> ${metadata.duration.toFixed(2)} ms</p>
      <p><strong>Registros:</strong> ${data.data?.length || 0}</p>
      <button onclick="downloadData()">💾 Descargar JSON</button>
    `;

    const status = document.getElementById('status');
    if (!status) return;
    status.innerHTML = '🟢 <strong>Datos recibidos correctamente</strong>'
    status.style.color = '#4CAF50';

    // Guardar datos para descarga
    window.receivedData = data;
  };
}

// Inicialización del iframe
const receiver = new DataReceiver();


// Escuchar mensajes del host
window.addEventListener('message', (event) => {
  // Validar origen del host
  if (event.origin !== 'http://localhost:3000') {
    console.warn('Origen no autorizado:', event.origin);
    return;
  }
  
  receiver.handleMessage(event);
});

// Notificar al host que estamos listos
window.addEventListener('DOMContentLoaded', () => {
  console.log('✅ Iframe: Listo para recibir datos');
});

// Función para descargar datos recibidos
window.downloadData = () => {
  if (!window.receivedData) {
    alert('No hay datos para descargar');
    return;
  }
  
  const blob = new Blob([JSON.stringify(window.receivedData, null, 2)], {
    type: 'application/json'
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `received_data_${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
};