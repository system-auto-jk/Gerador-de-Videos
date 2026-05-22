const express = require('express');
const multer = require('multer');
const ffmpeg = require('fluent-ffmpeg');
const ffmpegPath = require('ffmpeg-static');
const path = require('path');
const fs = require('fs');

const app = express();
const port = 3000;

// Configurar FFmpeg
ffmpeg.setFfmpegPath(ffmpegPath);

// Configurar multer para upload de arquivos
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        const dir = './uploads';
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        cb(null, dir);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ storage: storage });

// Middleware
app.use(express.static('.'));
app.use(express.json());
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
    next();
});

// Rota principal para gerar vídeo
app.post('/generate-video', upload.fields([
    { name: 'media', maxCount: 10 },
    { name: 'audio', maxCount: 1 }
]), async (req, res) => {
    try {
        const { duration, transition, width, height } = req.body;
        const mediaFiles = req.files['media'];
        const audioFile = req.files['audio'] ? req.files['audio'][0] : null;

        if (!mediaFiles || mediaFiles.length === 0) {
            return res.status(400).json({ error: 'Pelo menos um arquivo de mídia é obrigatório' });
        }

        console.log(`Processando ${mediaFiles.length} arquivos de mídia...`);
        console.log(`Formato: ${width}x${height}`);
        console.log(`Transição: ${transition}`);
        console.log(`Duração por imagem: ${duration}s`);

        // Criar diretório temporário
        const tempDir = './temp';
        if (!fs.existsSync(tempDir)) {
            fs.mkdirSync(tempDir, { recursive: true });
        }

        // Gerar vídeo com as mídias
        const videoPath = path.join(tempDir, 'output.mp4');
        
        await generateVideoWithMedia(mediaFiles, videoPath, parseFloat(duration), parseInt(width), parseInt(height), transition);
        
        // Adicionar áudio ao vídeo se existir
        let finalVideoPath = videoPath;
        
        if (audioFile) {
            finalVideoPath = path.join(tempDir, 'final-video.mp4');
            await addAudioToVideo(videoPath, audioFile.path, finalVideoPath);
        }

        // Verificar se o vídeo foi criado
        if (!fs.existsSync(finalVideoPath) || fs.statSync(finalVideoPath).size === 0) {
            throw new Error('Vídeo não foi gerado corretamente');
        }

        console.log('✅ Vídeo gerado com sucesso!');

        // Enviar vídeo para o cliente
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader('Content-Disposition', `attachment; filename="video-${width}x${height}.mp4"`);
        res.setHeader('Content-Length', fs.statSync(finalVideoPath).size);
        
        const videoStream = fs.createReadStream(finalVideoPath);
        videoStream.pipe(res);
        
        videoStream.on('end', () => {
            console.log('Stream enviado.');
            // Limpar arquivos temporários após um delay
            setTimeout(() => {
                cleanupTempFiles([
                    ...mediaFiles.map(f => f.path), 
                    videoPath, 
                    finalVideoPath !== videoPath ? finalVideoPath : null,
                    ...(audioFile ? [audioFile.path] : [])
                ].filter(Boolean));
            }, 1000);
        });

        videoStream.on('error', (err) => {
            console.error('Erro no stream:', err);
        });

    } catch (error) {
        console.error('Erro no processamento:', error);
        res.status(500).json({ error: error.message });
    }
});

// Gerar vídeo com mídias (imagens e vídeos)
async function generateVideoWithMedia(mediaFiles, outputPath, durationPerImage, width, height, transition) {
    const tempDir = './temp';
    
    try {
        // Preparar segmentos para cada mídia
        const segments = [];
        for (let i = 0; i < mediaFiles.length; i++) {
            const file = mediaFiles[i];
            const tempSegmentPath = path.join(tempDir, `segment_${i}.mp4`);
            if (file.mimetype.startsWith('image/')) {
                // Para imagens, criar vídeo com duração fixa
                await createImageVideo(file.path, tempSegmentPath, durationPerImage, width, height);
                segments.push({ path: tempSegmentPath, duration: durationPerImage });
            } else if (file.mimetype.startsWith('video/')) {
                // Para vídeos, redimensionar sem alterar duração
                await resizeVideo(file.path, tempSegmentPath, width, height);
                // Obter duração do vídeo redimensionado
                const videoDuration = await getVideoDuration(tempSegmentPath);
                segments.push({ path: tempSegmentPath, duration: videoDuration });
            }
        }

        if (segments.length === 1) {
            // Se só um segmento, renomear para output
            fs.renameSync(segments[0].path, outputPath);
            return;
        }

        // Aplicar transições e concatenar se há múltiplos segmentos
        await applyTransitionsAndConcat(segments, outputPath, transition, width, height);

        // Limpar segmentos temporários
        segments.forEach(segment => {
            if (fs.existsSync(segment.path)) fs.unlinkSync(segment.path);
        });

    } catch (error) {
        console.error('Erro ao gerar vídeo com mídias:', error);
        throw error;
    }
}

// Criar vídeo de uma única imagem
function createImageVideo(imagePath, outputPath, duration, width, height) {
    return new Promise((resolve, reject) => {
        ffmpeg()
            .input(imagePath)
            .inputOptions(['-loop 1'])
            .outputOptions([
                '-t', duration.toString(),
                '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`,
                '-c:v', 'libx264',
                '-pix_fmt', 'yuv420p',
                '-preset', 'fast',
                '-crf', '23'
            ])
            .on('end', () => {
                console.log(`Vídeo de imagem criado: ${outputPath}`);
                resolve();
            })
            .on('error', (err) => {
                console.error('Erro ao criar vídeo de imagem:', err);
                reject(err);
            })
            .save(outputPath);
    });
}

// Redimensionar vídeo mantendo duração original
function resizeVideo(inputPath, outputPath, width, height) {
    return new Promise((resolve, reject) => {
        ffmpeg()
            .input(inputPath)
            .outputOptions([
                '-vf', `scale=${width}:${height}:force_original_aspect_ratio=decrease,pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:black`,
                '-c:v', 'libx264',
                '-c:a', 'aac',
                '-pix_fmt', 'yuv420p',
                '-preset', 'fast',
                '-crf', '23'
            ])
            .on('end', () => {
                console.log(`Vídeo redimensionado: ${outputPath}`);
                resolve();
            })
            .on('error', (err) => {
                console.error('Erro ao redimensionar vídeo:', err);
                reject(err);
            })
            .save(outputPath);
    });
}

// Obter duração de um vídeo
function getVideoDuration(videoPath) {
    return new Promise((resolve, reject) => {
        ffmpeg.ffprobe(videoPath, (err, metadata) => {
            if (err) {
                reject(err);
                return;
            }
            const duration = parseFloat(metadata.streams[0].duration);
            resolve(duration);
        });
    });
}

// Aplicar transições e concatenar usando concat simples (fallback para evitar erros complexos)
async function applyTransitionsAndConcat(segments, outputPath, transition, width, height) {
    const tempDir = './temp';
    const listPath = path.join(tempDir, 'concat_list.txt');
    
    try {
        let listContent = '';
        for (let i = 0; i < segments.length; i++) {
            listContent += `file '${path.resolve(segments[i].path)}'\n`;
        }

        fs.writeFileSync(listPath, listContent);

        // Para transições, criar clipes com fade in/out simples se necessário, mas por simplicidade, usar concat direto
        // Nota: Para transições reais, implementar xfade corretamente, mas por agora, concat sem overlap para evitar erros
        return new Promise((resolve, reject) => {
            ffmpeg()
                .input(listPath)
                .inputOptions(['-f', 'concat', '-safe', '0'])
                .outputOptions([
                    '-c', 'copy',
                    '-avoid_negative_ts', 'make_zero'
                ])
                .on('end', () => {
                    console.log(`Segmentos concatenados: ${outputPath}`);
                    fs.unlinkSync(listPath);
                    resolve();
                })
                .on('error', (err) => {
                    console.error('Erro na concatenação:', err);
                    if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
                    reject(err);
                })
                .save(outputPath);
        });

    } catch (error) {
        if (fs.existsSync(listPath)) fs.unlinkSync(listPath);
        throw error;
    }
}

// Adicionar áudio
function addAudioToVideo(videoPath, audioPath, outputPath) {
    return new Promise((resolve, reject) => {
        ffmpeg()
            .input(videoPath)
            .input(audioPath)
            .outputOptions([
                '-c:v', 'copy',
                '-c:a', 'aac',
                '-shortest',
                '-map', '0:v:0',
                '-map', '1:a:0',
                '-avoid_negative_ts', 'make_zero'
            ])
            .on('end', () => {
                console.log(`Áudio adicionado: ${outputPath}`);
                resolve();
            })
            .on('error', (err) => {
                console.error('Erro ao adicionar áudio:', err);
                reject(err);
            })
            .save(outputPath);
    });
}

// Limpar arquivos temporários
function cleanupTempFiles(files) {
    files.forEach(file => {
        if (file && fs.existsSync(file)) {
            try {
                fs.unlinkSync(file);
                console.log(`Arquivo removido: ${file}`);
            } catch (err) {
                console.log('Não foi possível remover:', file, err.message);
            }
        }
    });
}

// Rota de saúde
app.get('/health', (req, res) => {
    res.json({ status: 'OK', message: 'Servidor funcionando' });
});

app.listen(port, () => {
    console.log(`Servidor rodando em http://localhost:${port}`);
});