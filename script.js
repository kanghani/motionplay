const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('output_canvas');
const canvasCtx = canvasElement.getContext('2d');
const centerMessage = document.getElementById('center_message');
const progressContainer = document.getElementById('progress_container');
const progressFill = document.getElementById('progress_fill');
const timerDisplay = document.getElementById('timer_display');
const effectContainer = document.getElementById('effect_container');

let gameState = 'IDLE'; // IDLE, COUNTDOWN, PLAYING, GAME_OVER
let energyScore = 0;
const maxEnergy = 10000; // 목표 에너지
let previousLandmarks = null;
let playTimer = null;
let timeLeft = 30;
let lastPopupScore = 0; // 이펙트 팝업 발생 기준 점수

// 화면 크기 조정에 따른 캔버스 해상도 맞춤
function resizeCanvas() {
    canvasElement.width = videoElement.videoWidth || 1920;
    canvasElement.height = videoElement.videoHeight || 1080;
}

function drawCyberpunkSkeleton(results) {
    canvasCtx.save();
    canvasCtx.clearRect(0, 0, canvasElement.width, canvasElement.height);
    
    // Canvas 해상도가 설정되어 있지 않으면 설정
    if (canvasElement.width !== videoElement.videoWidth && videoElement.videoWidth > 0) {
        resizeCanvas();
    }

    if (results.poseLandmarks) {
        // 발광 효과
        canvasCtx.shadowColor = '#ff007f';
        canvasCtx.shadowBlur = 15;
        
        drawConnectors(canvasCtx, results.poseLandmarks, POSE_CONNECTIONS,
                       {color: '#ff007f', lineWidth: 8});
        
        canvasCtx.shadowColor = '#00ffcc';
        canvasCtx.shadowBlur = 15;
        
        drawLandmarks(canvasCtx, results.poseLandmarks,
                      {color: '#00ffcc', lineWidth: 4, radius: 8});
    }
    canvasCtx.restore();
}

// 솜사탕 판정 알고리즘: 움직임 크기 및 속도 기반
function calculateMovementVelocity(current, previous) {
    let velocity = 0;
    // 추적할 관절 인덱스 (손목: 15, 16 / 발목: 27, 28)
    const targetJoints = [15, 16, 27, 28];
    
    targetJoints.forEach(index => {
        if (current[index] && previous[index]) {
            // 가시성(visibility)이 확보된 경우만 연산
            if (current[index].visibility > 0.5 && previous[index].visibility > 0.5) {
                const dx = current[index].x - previous[index].x;
                const dy = current[index].y - previous[index].y;
                velocity += Math.sqrt(dx * dx + dy * dy);
            }
        }
    });
    return velocity;
}

// 화려한 텍스트 이펙트 팝업
function showPopup(type) {
    const popup = document.createElement('div');
    popup.classList.add('popup_text');
    if (type === 'perfect') {
        popup.classList.add('perfect');
        popup.innerText = 'PERFECT!';
    } else {
        popup.innerText = 'GREAT!';
    }
    
    // 화면의 랜덤한 위치(중앙 부근)에 띄우기
    const offsetX = (Math.random() - 0.5) * 40; // -20vw ~ 20vw
    const offsetY = (Math.random() - 0.5) * 40; // -20vh ~ 20vh
    popup.style.left = `calc(50% + ${offsetX}vw)`;
    popup.style.top = `calc(50% + ${offsetY}vh)`;
    
    effectContainer.appendChild(popup);
    
    // 애니메이션 종료 후 삭제
    setTimeout(() => {
        popup.remove();
    }, 1000);
}

// 메인 게임 로직 루프 (매 프레임마다 호출)
function updateGameLogic(landmarks) {
    if (gameState === 'IDLE') {
        // 사람이 감지되면 카운트다운 시작
        const nose = landmarks[0];
        if (nose && nose.visibility > 0.5) {
            startGameSequence();
        }
    } else if (gameState === 'PLAYING') {
        // 이전 프레임과 비교해 움직임 계산
        if (previousLandmarks) {
            const movement = calculateMovementVelocity(landmarks, previousLandmarks);
            // 좌표계 정규화 값(0~1)을 고려해 점수에 스케일(가중치) 곱셈
            const points = movement * 500; 
            
            if (points > 5) { // 미세한 떨림 노이즈 필터링
                energyScore += points;
            }
            
            // 프로그레스 바 UI 업데이트
            let percentage = (energyScore / maxEnergy) * 100;
            if (percentage > 100) percentage = 100;
            progressFill.style.width = `${percentage}%`;
            
            // 보상 이펙트 로직: 에너지가 일정량 이상 찰 때마다 팝업
            if (energyScore - lastPopupScore > (maxEnergy / 10)) {
                lastPopupScore = energyScore;
                showPopup(Math.random() > 0.5 ? 'great' : 'perfect');
            }
        }
        previousLandmarks = landmarks;
    }
}

function startGameSequence() {
    gameState = 'COUNTDOWN';
    let count = 3;
    centerMessage.innerText = count;
    
    const countInterval = setInterval(() => {
        count--;
        if (count > 0) {
            centerMessage.innerText = count;
        } else if (count === 0) {
            centerMessage.innerText = 'START!';
            centerMessage.style.color = '#00ffcc';
        } else {
            clearInterval(countInterval);
            centerMessage.style.display = 'none';
            progressContainer.style.display = 'block';
            timerDisplay.style.display = 'block';
            gameState = 'PLAYING';
            startTimer();
        }
    }, 1000);
}

function startTimer() {
    playTimer = setInterval(() => {
        timeLeft--;
        timerDisplay.innerText = timeLeft;
        if (timeLeft <= 0) {
            endGame();
        }
    }, 1000);
}

function endGame() {
    clearInterval(playTimer);
    gameState = 'GAME_OVER';
    timerDisplay.style.display = 'none';
    
    centerMessage.style.display = 'block';
    centerMessage.style.color = '#00ffcc';
    centerMessage.style.fontSize = '5vw';
    centerMessage.innerHTML = "에너지 100% 충전 완료!<br>다음 구역으로 이동하세요!";
    
    // 폭죽처럼 여러 개 터뜨리기
    for (let i = 0; i < 5; i++) {
        setTimeout(() => showPopup(i % 2 === 0 ? 'perfect' : 'great'), i * 300);
    }
    
    // 10초 후 다음 플레이어를 위해 자동 리셋
    setTimeout(resetGame, 10000);
}

function resetGame() {
    gameState = 'IDLE';
    energyScore = 0;
    lastPopupScore = 0;
    timeLeft = 30;
    previousLandmarks = null;
    
    progressFill.style.width = '0%';
    progressContainer.style.display = 'none';
    timerDisplay.style.display = 'none';
    timerDisplay.innerText = '30';
    
    centerMessage.style.display = 'block';
    centerMessage.style.color = '#ffffff';
    centerMessage.style.fontSize = '8vw';
    centerMessage.innerHTML = "이곳에 서주세요";
}

// MediaPipe 초기화
const pose = new Pose({locateFile: (file) => {
  return `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`;
}});

pose.setOptions({
  modelComplexity: 1, // 0: 빠름, 1: 중간, 2: 정확
  smoothLandmarks: true,
  enableSegmentation: false,
  minDetectionConfidence: 0.5,
  minTrackingConfidence: 0.5
});

pose.onResults((results) => {
    drawCyberpunkSkeleton(results);
    if (results.poseLandmarks) {
        updateGameLogic(results.poseLandmarks);
    } else {
        // 사람이 화면에서 사라지면 idle 상태일때 랜드마크 초기화
        previousLandmarks = null;
    }
});

let lastVideoTime = -1;
async function processVideo() {
    if (videoElement.currentTime !== lastVideoTime) {
        lastVideoTime = videoElement.currentTime;
        await pose.send({image: videoElement});
    }
    requestAnimationFrame(processVideo);
}

async function startCamera() {
    try {
        const stream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 },
                facingMode: 'user'
            }
        });
        videoElement.srcObject = stream;
        
        videoElement.onloadedmetadata = () => {
            resizeCanvas();
            videoElement.play();
            requestAnimationFrame(processVideo);
        };
    } catch (error) {
        console.error("Camera access error:", error);
        alert("카메라를 불러올 수 없습니다. 권한을 확인해주세요.\n에러: " + error.message);
    }
}

// 카메라 시작
startCamera();
