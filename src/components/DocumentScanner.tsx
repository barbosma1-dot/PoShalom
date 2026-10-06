import React, { useRef, useState, useEffect } from 'react';
import { Camera, X, Check, RefreshCw, Sliders, Sun, Contrast as ContrastIcon, Sparkles, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { jsPDF } from 'jspdf';
import { cn } from '../lib/utils';
import { aiHeaders } from '../lib/aiAuth';

interface ScanResult {
  pdfBlob: Blob;
  fileName: string;
  aiData?: {
    description?: string;
    amount?: number;
    date?: string;
    type?: 'entrada' | 'saída';
  };
}

interface DocumentScannerProps {
  onScan: (result: ScanResult) => void;
  onClose: () => void;
}

export default function DocumentScanner({ onScan, onClose }: DocumentScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [capturedImage, setCapturedImage] = useState<string | null>(null);
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [loadingMessage, setLoadingMessage] = useState("");
  
  // Image adjustments
  const [brightness, setBrightness] = useState(120);
  const [contrast, setContrast] = useState(130);
  const [grayscale, setGrayscale] = useState(false);

  useEffect(() => {
    startCamera();
    return () => {
      if (stream) {
        stream.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  const startCamera = async () => {
    setError(null);
    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({ 
        video: { 
          facingMode: { ideal: 'environment' } 
        },
        audio: false 
      });
      setStream(mediaStream);
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        setIsCameraReady(true);
      }
    } catch (err) {
      console.error("Error accessing camera:", err);
      // Fallback to any video device
      try {
        const fallbackStream = await navigator.mediaDevices.getUserMedia({ video: true });
        setStream(fallbackStream);
        if (videoRef.current) {
          videoRef.current.srcObject = fallbackStream;
          setIsCameraReady(true);
        }
      } catch (fallbackErr) {
        setError("Acesso à câmera negado. Por favor, verifique se você permitiu o acesso à câmera nas configurações do seu navegador para este site. Se estiver em um celular, verifique também as permissões do sistema operacional.");
      }
    }
  };

  const capturePhoto = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      
      // Use video dimensions
      const width = video.videoWidth;
      const height = video.videoHeight;
      
      if (width === 0 || height === 0) return;

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(video, 0, 0, width, height);
        setCapturedImage(canvas.toDataURL('image/jpeg', 0.9));
        // Stop stream to save resources
        if (stream) {
          stream.getTracks().forEach(track => track.stop());
          setStream(null);
        }
      }
    }
  };

  const retake = () => {
    setCapturedImage(null);
    setError(null);
    startCamera();
  };

  const analyzeWithAI = async () => {
    if (!capturedImage) return null;
    
    try {
      const base64Image = capturedImage.split(',')[1];
      const response = await fetch("/api/gemini/analyze-document", {
        method: "POST",
        headers: await aiHeaders(),
        body: JSON.stringify({ base64Image })
      });
      
      if (!response.ok) {
        throw new Error(`Erro de resposta do servidor: ${response.statusText}`);
      }
      
      return await response.json();
    } catch (err) {
      console.error("AI Analysis error:", err);
      return null;
    }
  };

  const handleConfirm = async () => {
    if (!capturedImage || !canvasRef.current) {
      setError("Nenhuma imagem capturada ou erro no sistema de desenho.");
      return;
    }

    setIsAnalyzing(true);
    setError(null);
    setLoadingMessage("Iniciando processamento...");

    try {
      // 1. AI Analysis with timeout
      setLoadingMessage("Analisando documento com IA...");
      const aiPromise = analyzeWithAI();
      const timeoutPromise = new Promise((_, reject) => 
        setTimeout(() => reject(new Error("Timeout na análise de IA")), 15000)
      );
      
      let aiData = null;
      try {
        aiData = await Promise.race([aiPromise, timeoutPromise]) as any;
      } catch (aiErr) {
        console.warn("AI Analysis failed or timed out, continuing with manual entry:", aiErr);
        // We don't stop here, we just continue without AI data
      }

      // 2. PDF Generation
      setLoadingMessage("Gerando PDF otimizado...");
      
      const img = new Image();
      const pdfBlob = await new Promise<Blob>((resolve, reject) => {
        img.onload = () => {
          try {
            const canvas = canvasRef.current!;
            const ctx = canvas.getContext('2d')!;
            
            // Limit max dimension to 2000px for stability
            const MAX_DIM = 2000;
            let width = img.width;
            let height = img.height;
            
            if (width > MAX_DIM || height > MAX_DIM) {
              const ratio = Math.min(MAX_DIM / width, MAX_DIM / height);
              width *= ratio;
              height *= ratio;
            }

            canvas.width = width;
            canvas.height = height;
            
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            
            if ('filter' in ctx) {
              ctx.filter = `brightness(${brightness}%) contrast(${contrast}%) ${grayscale ? 'grayscale(100%)' : ''}`;
            }
            
            ctx.drawImage(img, 0, 0, width, height);
            
            const processedDataUrl = canvas.toDataURL('image/jpeg', 0.75);
            
            const orientation = width > height ? 'l' : 'p';
            // Use 'pt' and the actual dimensions
            const pdf = new jsPDF(orientation, 'pt', [width, height]);
            pdf.addImage(processedDataUrl, 'JPEG', 0, 0, width, height);
            
            resolve(pdf.output('blob'));
          } catch (e) {
            reject(e);
          }
        };
        img.onerror = () => reject(new Error("Erro ao carregar imagem capturada."));
        img.src = capturedImage;
      });
      
      try {
        onScan({
          pdfBlob,
          fileName: `scan_${Date.now()}.pdf`,
          aiData: aiData || undefined
        });
      } catch (scanErr) {
        console.error("Error in onScan callback:", scanErr);
        setError("Erro ao salvar os dados no sistema. Tente novamente.");
        setIsAnalyzing(false);
      }
    } catch (err) {
      console.error("Process error:", err);
      setError(`Erro: ${err instanceof Error ? err.message : 'Falha ao processar documento'}. Tente novamente.`);
      setIsAnalyzing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/90 backdrop-blur-md">
      <motion.div 
        initial={{ opacity: 0, scale: 0.9 }}
        animate={{ opacity: 1, scale: 1 }}
        className="relative bg-white w-full max-w-4xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="p-6 border-b border-slate-100 flex justify-between items-center bg-white">
          <div className="flex items-center gap-2">
            <h3 className="text-xl font-display font-bold text-slate-900">Digitalizar com IA</h3>
            <span className="bg-indigo-100 text-indigo-600 text-[10px] font-bold px-2 py-0.5 rounded-full flex items-center gap-1">
              <Sparkles size={10} /> GEMINI AI
            </span>
          </div>
          
          <div className="flex items-center gap-3">
            {!capturedImage ? (
              isCameraReady && (
                <button 
                  onClick={capturePhoto}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100"
                >
                  <Camera size={18} /> Tirar Foto
                </button>
              )
            ) : (
              <>
                <button 
                  onClick={retake}
                  disabled={isAnalyzing}
                  className="text-slate-500 hover:text-slate-700 p-2 rounded-xl hover:bg-slate-100 transition-colors disabled:opacity-50"
                  title="Tirar Outra"
                >
                  <RefreshCw size={20} />
                </button>
                <button 
                  onClick={handleConfirm}
                  disabled={isAnalyzing}
                  className="bg-indigo-600 text-white px-4 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700 transition-colors shadow-lg shadow-indigo-100 disabled:opacity-50"
                >
                  <Check size={18} /> Identificar e Salvar
                </button>
              </>
            )}
            <div className="w-px h-6 bg-slate-200 mx-1" />
            <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1">
              <X size={24} />
            </button>
          </div>
        </div>

        <div className="flex-1 bg-slate-100 relative overflow-hidden flex items-center justify-center">
          {isAnalyzing && (
            <div className="absolute inset-0 z-10 bg-white/60 backdrop-blur-sm flex flex-col items-center justify-center">
              <Loader2 className="text-indigo-600 animate-spin mb-4" size={48} />
              <p className="text-slate-900 font-bold">{loadingMessage}</p>
              <p className="text-slate-500 text-sm">Aguarde um momento...</p>
            </div>
          )}

          {!capturedImage ? (
            <>
              {error ? (
                <div className="text-center p-8">
                  <p className="text-rose-500 font-medium mb-4">{error}</p>
                  <button onClick={startCamera} className="bg-indigo-600 text-white px-6 py-2 rounded-xl font-bold">Tentar Novamente</button>
                </div>
              ) : (
                <div className="relative w-full h-full flex items-center justify-center">
                  <video 
                    ref={videoRef} 
                    autoPlay 
                    playsInline 
                    className="w-full h-full object-contain"
                  />
                </div>
              )}
            </>
          ) : (
            <div className="relative w-full h-full flex flex-col md:flex-row">
              <div className="flex-1 p-4 flex items-center justify-center overflow-hidden">
                <img 
                  src={capturedImage} 
                  alt="Captured" 
                  className="max-w-full max-h-full object-contain rounded-lg shadow-lg"
                  style={{ 
                    filter: `brightness(${brightness}%) contrast(${contrast}%) ${grayscale ? 'grayscale(100%)' : ''}` 
                  }}
                />
              </div>
              
              <div className="w-full md:w-72 bg-white p-6 border-l border-slate-100 flex flex-col gap-6">
                <div>
                  <h4 className="text-sm font-bold text-slate-900 mb-4 flex items-center gap-2">
                    <Sliders size={16} className="text-indigo-600" />
                    Ajustes de Imagem
                  </h4>
                  
                  <div className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-bold text-slate-500 uppercase">
                        <span className="flex items-center gap-1"><Sun size={12} /> Brilho</span>
                        <span>{brightness}%</span>
                      </div>
                      <input 
                        type="range" 
                        min="50" max="200" 
                        value={brightness} 
                        onChange={(e) => setBrightness(Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <div className="flex justify-between text-xs font-bold text-slate-500 uppercase">
                        <span className="flex items-center gap-1"><ContrastIcon size={12} /> Contraste</span>
                        <span>{contrast}%</span>
                      </div>
                      <input 
                        type="range" 
                        min="50" max="250" 
                        value={contrast} 
                        onChange={(e) => setContrast(Number(e.target.value))}
                        className="w-full accent-indigo-600"
                      />
                    </div>

                    <button 
                      onClick={() => setGrayscale(!grayscale)}
                      className={cn(
                        "w-full py-2 rounded-xl text-xs font-bold transition-all border",
                        grayscale ? "bg-slate-900 text-white border-slate-900" : "bg-white text-slate-600 border-slate-200 hover:border-slate-300"
                      )}
                    >
                      {grayscale ? "Remover P&B" : "Aplicar P&B"}
                    </button>
                  </div>
                </div>

                <div className="mt-auto">
                  <p className="text-[10px] text-slate-400 text-center leading-tight">
                    Ajuste a imagem para garantir que a IA consiga ler todos os dados corretamente.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
        
        <canvas ref={canvasRef} className="hidden" />
      </motion.div>
    </div>
  );
}
