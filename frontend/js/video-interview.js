/**
 * WebRTC Video Calling, Screen Sharing, Live Chat & Recording Controller
 * Full dual-party video/audio with ICE candidate queuing, media track syncing & role-aware UI
 */

let localStream = null;
let peerConnection = null;
let pendingIceCandidates = [];
let roomId = null;
let currentUser = null;
let isAudioMuted = false;
let isVideoMuted = false;
let isScreenSharing = false;
let isHandRaised = false;
let mediaRecorder = null;
let recordedChunks = [];
let callStartTime = null;
let callTimerInterval = null;
let activeSocket = null;
let remoteUserRole = null;
let remoteUserName = null;
let isControlDockInitialized = false;

const rtcConfig = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

let activeCandidateName = null;
let activeCandidateEmail = null;

document.addEventListener('DOMContentLoaded', async () => {
  currentUser = Auth.getUser();
  if (!currentUser) {
    window.location.href = `/pages/login.html?redirect=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    return;
  }

  // Setup lobby UI event handlers
  setupLobby();

  // Determine if a specific room was passed via URL parameter
  const urlParams = new URLSearchParams(window.location.search);
  const targetRoom = urlParams.get('room');

  if (targetRoom && targetRoom.trim()) {
    const cleanRoom = targetRoom.trim();
    const joinInput = document.getElementById('input-join-room-id');
    if (joinInput) joinInput.value = cleanRoom;

    // Show Lobby view with pre-populated room ID and validate
    showLobbyView();
    await validateAndPreviewRoom(cleanRoom);
  } else {
    // Show standard Lobby view for room creation or joining
    showLobbyView();
  }
});

/**
 * Setup Live Interview Lobby View and Listeners
 */
const setupLobby = () => {
  // Populate User Info in Lobby
  const userNameEl = document.getElementById('lobby-user-name');
  const userRoleEl = document.getElementById('lobby-user-role');
  const userAvatarEl = document.getElementById('lobby-user-avatar');
  const dashboardLink = document.getElementById('link-lobby-dashboard');
  const roleBadge = document.getElementById('lobby-role-badge');
  const createDescEl = document.getElementById('lobby-create-desc');

  if (userNameEl) {
    userNameEl.textContent = currentUser.name || 'User';
  }

  const roleNameMap = {
    candidate: 'Candidate',
    recruiter: 'Technical Recruiter',
    hr: 'HR Manager',
    admin: 'Platform Administrator',
  };

  if (userRoleEl) {
    userRoleEl.textContent = roleNameMap[currentUser.role] || currentUser.role || 'Member';
  }

  if (roleBadge) {
    roleBadge.textContent = roleNameMap[currentUser.role] || 'Live Session';
  }

  if (userAvatarEl) {
    userAvatarEl.textContent = (currentUser.name || 'U').charAt(0).toUpperCase();
  }

  if (dashboardLink) {
    dashboardLink.addEventListener('click', (e) => {
      e.preventDefault();
      Auth.redirectToRoleDashboard(currentUser.role);
    });
  }

  if (createDescEl) {
    if (currentUser.role === 'candidate') {
      createDescEl.textContent = 'Create a peer practice interview room and share the room ID to invite someone.';
    } else {
      createDescEl.textContent = 'Start a new interview session and share the room ID with your candidate.';
    }
  }

  // Hide "Create Room" section entirely for candidates — only HR/Recruiter/Admin can create rooms
  const createGroup = document.getElementById('lobby-create-group');
  const lobbyDivider = document.querySelector('.lobby-divider');
  if (currentUser.role === 'candidate') {
    if (createGroup) createGroup.classList.add('d-none');
    if (lobbyDivider) lobbyDivider.classList.add('d-none');
  }

  // Pre-populate candidate name and email
  const candNameInput = document.getElementById('input-candidate-name');
  const candEmailInput = document.getElementById('input-candidate-email');
  if (candNameInput && !candNameInput.value) {
    candNameInput.value = currentUser.name || '';
  }
  if (candEmailInput && !candEmailInput.value) {
    candEmailInput.value = currentUser.email || '';
  }

  // Create Room Button
  const createBtn = document.getElementById('btn-lobby-create');
  if (createBtn) {
    createBtn.addEventListener('click', async () => {
      // Double-guard: candidates cannot create rooms
      if (currentUser.role === 'candidate') {
        showToast('Candidates cannot create interview rooms. Please enter a Room ID to join.', 'warning');
        return;
      }
      try {
        createBtn.disabled = true;
        createBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Creating Room...';

        const res = await API.post('/interview/create', {
          title: `${currentUser.name}'s Interview`,
          type: 'live',
          roleCategory: 'Full Stack Developer',
        });

        const newRoomId = res.interview ? res.interview.roomId : null;
        if (!newRoomId) {
          throw new Error('Server did not return a valid Room ID.');
        }

        // Display created room group
        const createGroupEl = document.getElementById('lobby-create-group');
        const createdGroup = document.getElementById('lobby-created-room');
        const createdIdEl = document.getElementById('lobby-created-room-id');
        const createdRoleEl = document.getElementById('created-detail-role');
        const createdStatusEl = document.getElementById('lobby-created-room-status');

        if (createdIdEl) createdIdEl.textContent = newRoomId;
        if (createdRoleEl) createdRoleEl.textContent = res.interview?.roleCategory || 'Full Stack Developer';
        if (createdStatusEl) createdStatusEl.textContent = res.interview?.status || 'Scheduled';
        if (createGroupEl) createGroupEl.classList.add('d-none');
        if (createdGroup) createdGroup.classList.remove('d-none');

        showToast('Interview Room created successfully! Share the invitation link or click Enter.', 'success');

        // Copy button in created room view
        const copyBtn = document.getElementById('btn-lobby-copy-room');
        if (copyBtn) {
          copyBtn.onclick = () => {
            const shareUrl = `${window.location.origin}/pages/live-interview.html?room=${encodeURIComponent(newRoomId)}`;
            navigator.clipboard.writeText(shareUrl).then(() => {
              showToast('Invitation link copied to clipboard!', 'success');
              copyBtn.innerHTML = '<i class="fa-solid fa-check me-1"></i> Copied';
              setTimeout(() => { copyBtn.innerHTML = '<i class="fa-solid fa-link me-1"></i> Copy Link'; }, 2000);
            }).catch(() => {
              showToast(`Room ID: ${newRoomId}`, 'info');
            });
          };
        }

        // Enter Created Room button
        const enterCreatedBtn = document.getElementById('btn-lobby-enter-created');
        if (enterCreatedBtn) {
          enterCreatedBtn.onclick = () => { enterInterviewRoom(newRoomId); };
        }

        // Back from Created Room button
        const backCreatedBtn = document.getElementById('btn-lobby-back-from-created');
        if (backCreatedBtn) {
          backCreatedBtn.onclick = () => {
            if (createGroupEl) createGroupEl.classList.remove('d-none');
            if (createdGroup) createdGroup.classList.add('d-none');
          };
        }
      } catch (err) {
        showToast(err.message || 'Failed to create interview room.', 'error');
      } finally {
        createBtn.disabled = false;
        createBtn.innerHTML = '<i class="fa-solid fa-door-open me-2"></i> Create New Room';
      }
    });
  }

  // Join Room Action (Button and Enter Key)
  const joinBtn = document.getElementById('btn-lobby-join');
  const joinInput = document.getElementById('input-join-room-id');
  const joinErrorEl = document.getElementById('lobby-join-error');

  // Clean extracted room ID helper
  const cleanRoomId = (val) => {
    if (!val) return '';
    let cleaned = val.trim();
    if (cleaned.includes('room=')) {
      try {
        const parsedUrl = new URL(cleaned.startsWith('http') ? cleaned : `http://localhost/${cleaned}`);
        const parsedParam = parsedUrl.searchParams.get('room');
        if (parsedParam) return parsedParam.trim();
      } catch (e) {
        const match = cleaned.match(/room=([a-zA-Z0-9_-]+)/);
        if (match && match[1]) return match[1].trim();
      }
    } else if (cleaned.includes('/')) {
      const parts = cleaned.split('/');
      const last = parts[parts.length - 1];
      if (last) return last.trim();
    }
    return cleaned;
  };

  const validateAndPreviewRoom = async (rawRoomId) => {
    const id = cleanRoomId(rawRoomId);
    const previewCard = document.getElementById('lobby-room-preview');
    const joinErrorEl = document.getElementById('lobby-join-error');
    if (!id) {
      if (previewCard) previewCard.classList.add('d-none');
      return null;
    }

    try {
      const res = await API.get(`/interview/validate/${encodeURIComponent(id)}`);
      if (res.valid && res.interview) {
        if (joinErrorEl) joinErrorEl.classList.add('d-none');
        if (previewCard) {
          previewCard.classList.remove('d-none');
          const titleEl = document.getElementById('preview-room-title');
          const statusEl = document.getElementById('preview-room-status');
          const hostEl = document.getElementById('preview-interviewer-name');
          const roleEl = document.getElementById('preview-role-category');

          if (titleEl) titleEl.textContent = res.interview.title || 'Technical Interview';
          if (statusEl) {
            statusEl.textContent = res.interview.status ? res.interview.status.toUpperCase() : 'SCHEDULED';
            statusEl.className = res.interview.status === 'ongoing' ? 'badge badge-glass-success' : 'badge badge-glass-cyan';
          }
          if (hostEl) hostEl.textContent = res.interview.interviewerName || 'Assigned Interviewer';
          if (roleEl) roleEl.textContent = res.interview.roleCategory || 'Full Stack';
        }

        // Pre-fill candidate fields if available from server invitation
        const candNameInput = document.getElementById('input-candidate-name');
        const candEmailInput = document.getElementById('input-candidate-email');
        if (candNameInput && !candNameInput.value && res.interview.candidateName) {
          candNameInput.value = res.interview.candidateName;
        }
        if (candEmailInput && !candEmailInput.value && res.interview.candidateEmail) {
          candEmailInput.value = res.interview.candidateEmail;
        }
        return res;
      } else {
        if (previewCard) previewCard.classList.add('d-none');
        if (joinErrorEl) {
          joinErrorEl.textContent = res.message || 'Room is unavailable or closed.';
          joinErrorEl.classList.remove('d-none');
        }
        return null;
      }
    } catch (err) {
      if (previewCard) previewCard.classList.add('d-none');
      if (joinErrorEl) {
        joinErrorEl.textContent = err.message || 'Could not validate room on server.';
        joinErrorEl.classList.remove('d-none');
      }
      return null;
    }
  };

  // Expose validateAndPreviewRoom for URL param handler
  window.validateAndPreviewRoom = validateAndPreviewRoom;

  const executeJoin = async () => {
    if (!joinInput) return;
    const rawVal = joinInput.value.trim();
    const inputVal = cleanRoomId(rawVal);

    if (!inputVal) {
      if (joinErrorEl) {
        joinErrorEl.textContent = 'Please enter a valid Interview Room ID.';
        joinErrorEl.classList.remove('d-none');
      }
      joinInput.focus();
      return;
    }

    const candNameInput = document.getElementById('input-candidate-name');
    const candEmailInput = document.getElementById('input-candidate-email');
    const candidateName = (candNameInput?.value || currentUser.name || '').trim();
    const candidateEmail = (candEmailInput?.value || currentUser.email || '').trim().toLowerCase();

    if (joinErrorEl) joinErrorEl.classList.add('d-none');

    if (joinBtn) {
      joinBtn.disabled = true;
      joinBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin me-2"></i> Validating & Joining...';
    }

    try {
      // 1. Validate room on server
      const validation = await validateAndPreviewRoom(inputVal);
      if (!validation || !validation.valid) {
        return;
      }

      // 2. Candidate join registration in MongoDB
      if (currentUser.role === 'candidate' || candidateName) {
        try {
          await API.post('/interview/join-room', {
            roomId: inputVal,
            candidateName,
            candidateEmail,
          });
        } catch (e) {
          // If join registration fails due to access, display error
          if (e.message && e.message.includes('closed')) {
            if (joinErrorEl) {
              joinErrorEl.textContent = e.message;
              joinErrorEl.classList.remove('d-none');
            }
            return;
          }
        }
      }

      enterInterviewRoom(inputVal, candidateName, candidateEmail);
    } catch (err) {
      if (joinErrorEl) {
        joinErrorEl.textContent = err.message || 'Failed to enter interview room.';
        joinErrorEl.classList.remove('d-none');
      }
    } finally {
      if (joinBtn) {
        joinBtn.disabled = false;
        joinBtn.innerHTML = '<i class="fa-solid fa-arrow-right-to-bracket me-2"></i> Join Interview Room';
      }
    }
  };

  if (joinBtn) {
    joinBtn.addEventListener('click', executeJoin);
  }

  if (joinInput) {
    joinInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        executeJoin();
      }
    });

    // Auto-preview room when typing/pasting
    let debounceTimer = null;
    joinInput.addEventListener('input', () => {
      if (joinErrorEl) joinErrorEl.classList.add('d-none');
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        const val = cleanRoomId(joinInput.value);
        if (val && val.length >= 6) {
          validateAndPreviewRoom(val);
        }
      }, 500);
    });
  }

  // Header copy link button in video view
  const copyBtn = document.getElementById('btn-copy-room-id');
  if (copyBtn) {
    copyBtn.addEventListener('click', () => {
      const fullUrl = window.location.href;
      navigator.clipboard.writeText(fullUrl).then(() => {
        showToast('Interview room link copied to clipboard!', 'success');
      }).catch(() => {
        showToast(`Room ID: ${roomId}`, 'info');
      });
    });
  }

  // Header back to lobby button in video view
  const backToLobbyBtn = document.getElementById('btn-back-to-lobby');
  if (backToLobbyBtn) {
    backToLobbyBtn.addEventListener('click', () => {
      if (confirm('Leave current video call and return to the interview lobby?')) {
        exitToLobby();
      }
    });
  }
};

/**
 * Transition from Call back to Lobby view cleanly
 */
const showLobbyView = () => {
  const lobbySection = document.getElementById('interview-lobby');
  const videoView = document.getElementById('interview-video-view');

  if (lobbySection) lobbySection.classList.remove('d-none');
  if (videoView) videoView.classList.add('d-none');

  // Clean URL if query parameter exists
  if (window.location.search) {
    window.history.pushState({}, '', window.location.pathname);
  }

  // Reset lobby sub-panels
  const createGroup = document.getElementById('lobby-create-group');
  const createdGroup = document.getElementById('lobby-created-room');
  if (createGroup) createGroup.classList.remove('d-none');
  if (createdGroup) createdGroup.classList.add('d-none');

  const joinInput = document.getElementById('input-join-room-id');
  if (joinInput) joinInput.value = '';
  const joinErrorEl = document.getElementById('lobby-join-error');
  if (joinErrorEl) joinErrorEl.classList.add('d-none');
};

/**
 * Enter Interview Room: switch view, start media, join socket
 */
const enterInterviewRoom = async (targetRoomId, candidateName, candidateEmail) => {
  roomId = targetRoomId;
  if (candidateName) activeCandidateName = candidateName;
  if (candidateEmail) activeCandidateEmail = candidateEmail;

  // Update URL with room parameter
  const newUrl = `${window.location.pathname}?room=${encodeURIComponent(roomId)}`;
  if (window.location.search !== `?room=${encodeURIComponent(roomId)}`) {
    window.history.pushState({ path: newUrl }, '', newUrl);
  }

  // Switch display
  const lobbySection = document.getElementById('interview-lobby');
  const videoView = document.getElementById('interview-video-view');
  if (lobbySection) lobbySection.classList.add('d-none');
  if (videoView) videoView.classList.remove('d-none');

  const roomDisplayEl = document.getElementById('active-room-id-display');
  if (roomDisplayEl) roomDisplayEl.textContent = roomId;

  // Setup UI role configuration
  setupRoleUI();

  // Initialize media, signaling and controls
  await initializeMedia();
  setupSocketSignaling();
  if (!isControlDockInitialized) {
    setupControlDockListeners();
    isControlDockInitialized = true;
  }
  startCallTimer();
  loadInterviewDetails();
};

/**
 * Exit active call and return to lobby
 */
const exitToLobby = () => {
  // Stop local stream tracks
  if (localStream) {
    localStream.getTracks().forEach((track) => track.stop());
    localStream = null;
  }

  // Close peer connection
  if (peerConnection) {
    try {
      peerConnection.close();
    } catch (e) {}
    peerConnection = null;
  }

  // Disconnect active socket
  if (activeSocket) {
    try {
      activeSocket.disconnect();
    } catch (e) {}
    activeSocket = null;
  }

  // Stop call timer
  if (callTimerInterval) {
    clearInterval(callTimerInterval);
    callTimerInterval = null;
  }
  const timerBadge = document.getElementById('call-timer-badge');
  if (timerBadge) timerBadge.textContent = '00:00';

  // Stop recording if active
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    try {
      mediaRecorder.stop();
    } catch (e) {}
    mediaRecorder = null;
  }

  // Reset video elements
  const localVideo = document.getElementById('local-video');
  const localFallback = document.getElementById('local-video-fallback');
  if (localVideo) {
    localVideo.srcObject = null;
    localVideo.classList.add('d-none');
  }
  if (localFallback) localFallback.classList.remove('d-none');

  const remoteVideo = document.getElementById('remote-video');
  const remoteFallback = document.getElementById('remote-video-fallback');
  if (remoteVideo) {
    remoteVideo.srcObject = null;
    remoteVideo.classList.add('d-none');
  }
  if (remoteFallback) remoteFallback.classList.remove('d-none');

  showLobbyView();
  showToast('Returned to interview lobby.', 'info');
};

/**
 * Configure UI labels, icons, and waiting status according to user role
 */
const setupRoleUI = () => {
  const isCandidate = currentUser.role === 'candidate';
  const localNameEl = document.getElementById('local-user-name');
  const localRoleIcon = document.getElementById('local-role-icon');
  const localAvatarText = document.getElementById('local-avatar-text');
  const remoteRoleLabel = document.getElementById('remote-role-label');
  const remoteRoleIcon = document.getElementById('remote-role-icon');
  const remoteUserNameEl = document.getElementById('remote-user-name');
  const remoteUserStatusEl = document.getElementById('remote-user-status');
  const connectionStatusEl = document.getElementById('webrtc-connection-status');
  const remoteAvatarIcon = document.getElementById('remote-avatar-icon');

  if (localAvatarText) {
    localAvatarText.textContent = (currentUser.name || 'U').charAt(0).toUpperCase();
  }

  if (isCandidate) {
    if (localNameEl) localNameEl.textContent = `${currentUser.name} (Candidate - You)`;
    if (localRoleIcon) localRoleIcon.className = 'fa-solid fa-user small text-cyan';

    if (remoteRoleLabel) remoteRoleLabel.textContent = 'Interviewer Panel';
    if (remoteRoleIcon) remoteRoleIcon.className = 'fa-solid fa-briefcase small text-purple';
    if (remoteUserNameEl) remoteUserNameEl.textContent = 'Recruiter / Interviewer';
    if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Waiting for recruiter to join';
    if (remoteAvatarIcon) remoteAvatarIcon.className = 'fa-solid fa-user-tie';

    if (connectionStatusEl) {
      connectionStatusEl.textContent = 'Waiting for recruiter to join';
      connectionStatusEl.className = 'badge badge-glass-warning';
    }
  } else {
    // Recruiter / HR / Admin role
    const roleTitle = currentUser.role === 'hr' ? 'HR Manager' : currentUser.role === 'admin' ? 'Administrator' : 'Recruiter';
    if (localNameEl) localNameEl.textContent = `${currentUser.name} (${roleTitle} - You)`;
    if (localRoleIcon) localRoleIcon.className = 'fa-solid fa-briefcase small text-purple';

    if (remoteRoleLabel) remoteRoleLabel.textContent = 'Candidate Panel';
    if (remoteRoleIcon) remoteRoleIcon.className = 'fa-solid fa-user small text-cyan';
    if (remoteUserNameEl) remoteUserNameEl.textContent = 'Candidate';
    if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Waiting for candidate to join';
    if (remoteAvatarIcon) remoteAvatarIcon.className = 'fa-solid fa-user-graduate';

    if (connectionStatusEl) {
      connectionStatusEl.textContent = 'Waiting for candidate to join';
      connectionStatusEl.className = 'badge badge-glass-warning';
    }
  }
};

/**
 * Load interview session details from backend API
 */
const loadInterviewDetails = async () => {
  try {
    const res = await API.get(`/interview/${roomId}`);
    if (res.interview) {
      const interview = res.interview;
      if (currentUser.role === 'candidate') {
        const interviewer = interview.recruiter || interview.hr;
        if (interviewer && interviewer.name) {
          const remoteUserNameEl = document.getElementById('remote-user-name');
          if (remoteUserNameEl) remoteUserNameEl.textContent = interviewer.name;
        }
      } else {
        const candName = interview.candidateName || interview.candidate?.name;
        if (candName) {
          const remoteUserNameEl = document.getElementById('remote-user-name');
          if (remoteUserNameEl) remoteUserNameEl.textContent = candName;
        }
      }
    }
  } catch (err) {
    // Non-fatal if room is demo/test
  }
};

/**
 * Initialize local camera and microphone stream
 */
const initializeMedia = async () => {
  const localVideo = document.getElementById('local-video');
  const fallbackEl = document.getElementById('local-video-fallback');
  const micIndicator = document.getElementById('local-mic-indicator');
  const camIndicator = document.getElementById('local-cam-indicator');

  try {
    localStream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: true,
    });

    if (localVideo) {
      localVideo.srcObject = localStream;
      localVideo.classList.remove('d-none');
    }
    if (fallbackEl) fallbackEl.classList.add('d-none');

    // Update local indicator badges
    if (micIndicator) micIndicator.innerHTML = '<i class="fa-solid fa-microphone text-success"></i>';
    if (camIndicator) camIndicator.innerHTML = '<i class="fa-solid fa-video text-success"></i>';
  } catch (err) {
    showToast('Camera or Microphone access was denied or device not found. Operating in restricted mode.', 'warning');
    if (fallbackEl) fallbackEl.classList.remove('d-none');
    if (localVideo) localVideo.classList.add('d-none');

    if (micIndicator) micIndicator.innerHTML = '<i class="fa-solid fa-microphone-slash text-danger"></i>';
    if (camIndicator) camIndicator.innerHTML = '<i class="fa-solid fa-video-slash text-danger"></i>';
  }
};

/**
 * Setup Socket.io Signaling and WebRTC Events
 */
const setupSocketSignaling = () => {
  if (typeof io === 'undefined') return;

  if (activeSocket) {
    try {
      activeSocket.disconnect();
    } catch (e) {}
    activeSocket = null;
  }

  const token = Auth.getToken();
  const socket = io({
    auth: { token },
  });

  activeSocket = socket;
  window.activeSocket = socket;

  socket.on('connect', () => {
    // Join the interview room with user authorization payload
    socket.emit('join-interview-room', {
      roomId,
      userId: currentUser.id || currentUser._id,
      userName: activeCandidateName || currentUser.name,
      userRole: currentUser.role,
      candidateName: activeCandidateName,
      candidateEmail: activeCandidateEmail,
    });
  });

  // Handle unauthorized room error from backend
  socket.on('room-error', ({ message }) => {
    showToast(message || 'Access denied to interview room.', 'error', 8000);
    const connectionStatusEl = document.getElementById('webrtc-connection-status');
    if (connectionStatusEl) {
      connectionStatusEl.textContent = 'Access Denied';
      connectionStatusEl.className = 'badge bg-danger';
    }
    const remoteUserStatusEl = document.getElementById('remote-user-status');
    if (remoteUserStatusEl) remoteUserStatusEl.textContent = message;
  });

  // Successfully joined room
  socket.on('room-joined-success', ({ participantCount, existingParticipants }) => {
    const connectionStatusEl = document.getElementById('webrtc-connection-status');
    const isCandidate = currentUser.role === 'candidate';

    if (participantCount <= 1) {
      if (connectionStatusEl) {
        connectionStatusEl.textContent = isCandidate ? 'Waiting for recruiter to join' : 'Waiting for candidate to join';
        connectionStatusEl.className = 'badge badge-glass-warning';
      }
    } else {
      // Another participant is already in the room
      if (existingParticipants && existingParticipants.length > 0) {
        const peer = existingParticipants[0];
        remoteUserName = peer.userName;
        remoteUserRole = peer.userRole;

        const remoteNameEl = document.getElementById('remote-user-name');
        if (remoteNameEl) remoteNameEl.textContent = peer.userName;

        const remoteUserStatusEl = document.getElementById('remote-user-status');
        if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Connecting to peer...';

        if (connectionStatusEl) {
          connectionStatusEl.textContent = 'Connecting...';
          connectionStatusEl.className = 'badge badge-glass-warning';
        }
      }
    }
  });

  // When a peer joins the room (we are the initiator / caller)
  socket.on('user-joined', async ({ userId, userName, userRole, socketId }) => {
    remoteUserName = userName;
    remoteUserRole = userRole;

    showToast(`${userName} (${userRole}) joined the interview room!`, 'info');

    const remoteNameEl = document.getElementById('remote-user-name');
    if (remoteNameEl) remoteNameEl.textContent = userName;

    const remoteUserStatusEl = document.getElementById('remote-user-status');
    if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Establishing live connection...';

    const connectionStatusEl = document.getElementById('webrtc-connection-status');
    if (connectionStatusEl) {
      connectionStatusEl.textContent = 'Connecting...';
      connectionStatusEl.className = 'badge badge-glass-warning';
    }

    // Create RTCPeerConnection and send Offer
    createPeerConnection(socketId);

    try {
      const offer = await peerConnection.createOffer({
        offerToReceiveAudio: true,
        offerToReceiveVideo: true,
      });
      await peerConnection.setLocalDescription(offer);

      socket.emit('webrtc-offer', {
        roomId,
        sdp: offer,
        senderId: currentUser.id || currentUser._id,
        senderName: currentUser.name,
        targetSocketId: socketId,
      });

      // Broadcast our current audio/video track state to peer
      socket.emit('media-toggle', { roomId, kind: 'audio', enabled: !isAudioMuted, userName: currentUser.name });
      socket.emit('media-toggle', { roomId, kind: 'video', enabled: !isVideoMuted, userName: currentUser.name });
    } catch (e) {
      // Offer error handling
    }
  });

  // Handle incoming WebRTC Offer (we are the receiver / callee)
  socket.on('webrtc-offer', async ({ sdp, senderName, senderRole, senderSocketId }) => {
    remoteUserName = senderName;
    remoteUserRole = senderRole;

    const remoteNameEl = document.getElementById('remote-user-name');
    if (remoteNameEl) remoteNameEl.textContent = senderName;

    const remoteUserStatusEl = document.getElementById('remote-user-status');
    if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Connecting to live video...';

    const connectionStatusEl = document.getElementById('webrtc-connection-status');
    if (connectionStatusEl) {
      connectionStatusEl.textContent = 'Connecting...';
      connectionStatusEl.className = 'badge badge-glass-warning';
    }

    createPeerConnection(senderSocketId);

    try {
      await peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
      await drainPendingIceCandidates();

      const answer = await peerConnection.createAnswer();
      await peerConnection.setLocalDescription(answer);

      socket.emit('webrtc-answer', {
        roomId,
        sdp: answer,
        senderId: currentUser.id || currentUser._id,
        targetSocketId: senderSocketId,
      });

      // Send our initial media status
      socket.emit('media-toggle', { roomId, kind: 'audio', enabled: !isAudioMuted, userName: currentUser.name });
      socket.emit('media-toggle', { roomId, kind: 'video', enabled: !isVideoMuted, userName: currentUser.name });
    } catch (e) {
      // Offer answering error
    }
  });

  // Handle incoming WebRTC Answer
  socket.on('webrtc-answer', async ({ sdp }) => {
    try {
      if (peerConnection && peerConnection.signalingState !== 'stable') {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(sdp));
        await drainPendingIceCandidates();
      }
    } catch (e) {
      // Set remote answer error
    }
  });

  // Handle ICE Candidates with robust queueing
  socket.on('ice-candidate', async ({ candidate }) => {
    try {
      if (!candidate) return;
      if (peerConnection && peerConnection.remoteDescription && peerConnection.remoteDescription.type) {
        await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
      } else {
        pendingIceCandidates.push(candidate);
      }
    } catch (e) {
      // ICE candidate addition error
    }
  });

  // Remote Media track toggle handler (Mic / Cam on/off)
  socket.on('peer-media-toggle', ({ kind, enabled, userName }) => {
    const remoteMicIndicator = document.getElementById('remote-mic-indicator');
    const remoteCamIndicator = document.getElementById('remote-cam-indicator');
    const remoteVideo = document.getElementById('remote-video');
    const remoteFallback = document.getElementById('remote-video-fallback');
    const remoteUserStatusEl = document.getElementById('remote-user-status');

    if (kind === 'audio') {
      if (remoteMicIndicator) {
        remoteMicIndicator.innerHTML = enabled
          ? '<i class="fa-solid fa-microphone text-success"></i>'
          : '<i class="fa-solid fa-microphone-slash text-danger"></i>';
        remoteMicIndicator.title = `${userName || 'Peer'} microphone ${enabled ? 'active' : 'muted'}`;
      }
    } else if (kind === 'video') {
      if (remoteCamIndicator) {
        remoteCamIndicator.innerHTML = enabled
          ? '<i class="fa-solid fa-video text-success"></i>'
          : '<i class="fa-solid fa-video-slash text-danger"></i>';
        remoteCamIndicator.title = `${userName || 'Peer'} camera ${enabled ? 'active' : 'off'}`;
      }

      if (!enabled) {
        if (remoteVideo) remoteVideo.classList.add('d-none');
        if (remoteFallback) remoteFallback.classList.remove('d-none');
        if (remoteUserStatusEl) remoteUserStatusEl.textContent = 'Camera is turned off';
      } else {
        if (remoteVideo && remoteVideo.srcObject) {
          remoteVideo.classList.remove('d-none');
          if (remoteFallback) remoteFallback.classList.add('d-none');
        }
      }
    }
  });

  // In-call Chat Receiver
  socket.on('interview-chat-message', (data) => {
    appendChatMessage(data);
  });

  // Raise Hand event
  socket.on('user-raise-hand', ({ userName, isRaised }) => {
    if (isRaised) {
      showToast(`✋ ${userName} raised their hand!`, 'info');
    }
  });

  // Peer Disconnected / Left Room
  socket.on('user-left', ({ userName }) => {
    showToast(`${userName} disconnected from the call.`, 'warning');
    cleanupPeerConnection();

    // Return to lobby view after peer leaves
    exitToLobby();
  });
};

/**
 * Create RTCPeerConnection instance and attach track/ice/state listeners
 */
const createPeerConnection = (targetSocketId) => {
  if (peerConnection) {
    try { peerConnection.close(); } catch (e) {}
    peerConnection = null;
  }
  peerConnection = new RTCPeerConnection(rtcConfig);
  pendingIceCandidates = [];

  // Add local tracks (audio & video) to the connection
  if (localStream) {
    localStream.getTracks().forEach(track => peerConnection.addTrack(track, localStream));
  }

  // ICE candidate handling
  peerConnection.onicecandidate = event => {
    if (event.candidate && activeSocket) {
      activeSocket.emit('ice-candidate', {
        roomId,
        candidate: event.candidate,
        senderId: currentUser.id || currentUser._id,
        targetSocketId,
      });
    }
  };

  // Remote track handling – assign to remote video element only
  peerConnection.ontrack = event => {
    const remoteVideo = document.getElementById('remote-video');
    const remoteFallback = document.getElementById('remote-video-fallback');
    const remoteMicIndicator = document.getElementById('remote-mic-indicator');
    const remoteCamIndicator = document.getElementById('remote-cam-indicator');
    if (event.streams && event.streams[0]) {
      if (remoteVideo.srcObject !== event.streams[0]) {
        remoteVideo.srcObject = event.streams[0];
      }
    }
    remoteVideo.classList.remove('d-none');
    remoteVideo.play().catch(() => {});
    if (remoteFallback) remoteFallback.classList.add('d-none');
    // Update indicators to active state on first remote stream
    if (remoteMicIndicator && remoteMicIndicator.innerHTML.includes('slash')) {
      remoteMicIndicator.innerHTML = '<i class="fa-solid fa-microphone text-success"></i>';
    }
    if (remoteCamIndicator && remoteCamIndicator.innerHTML.includes('slash')) {
      remoteCamIndicator.innerHTML = '<i class="fa-solid fa-video text-success"></i>';
    }
  };

  // Connection state UI updates
  peerConnection.onconnectionstatechange = () => {
    const statusEl = document.getElementById('webrtc-connection-status');
    const connBadgeEl = document.getElementById('remote-conn-badge');
    const state = peerConnection.connectionState;
    if (state === 'connected') {
      if (statusEl) { statusEl.textContent = 'Connected (Live)'; statusEl.className = 'badge badge-glass-success'; }
      if (connBadgeEl) { connBadgeEl.textContent = 'Connected'; connBadgeEl.className = 'badge badge-glass-success'; }
      const remoteVideo = document.getElementById('remote-video');
      const remoteFallback = document.getElementById('remote-video-fallback');
      if (remoteVideo && remoteVideo.srcObject) { remoteVideo.classList.remove('d-none'); if (remoteFallback) remoteFallback.classList.add('d-none'); }
    } else if (state === 'connecting') {
      if (statusEl) { statusEl.textContent = 'Connecting...'; statusEl.className = 'badge badge-glass-warning'; }
      if (connBadgeEl) { connBadgeEl.textContent = 'Connecting'; connBadgeEl.className = 'badge badge-glass-warning'; }
    } else {
      const isCandidate = currentUser.role === 'candidate';
      if (statusEl) { statusEl.textContent = isCandidate ? 'Waiting for recruiter to join' : 'Waiting for candidate to join'; statusEl.className = 'badge badge-glass-warning'; }
      if (connBadgeEl) { connBadgeEl.textContent = 'Offline'; connBadgeEl.className = 'badge badge-glass-purple'; }
      const remoteVideo = document.getElementById('remote-video');
      const remoteFallback = document.getElementById('remote-video-fallback');
      if (remoteVideo) remoteVideo.classList.add('d-none');
      if (remoteFallback) remoteFallback.classList.remove('d-none');
    }
  };
  return peerConnection;
};

/**
 * Flush queued ICE candidates after setRemoteDescription
 */
const drainPendingIceCandidates = async () => {
  if (!peerConnection) return;
  while (pendingIceCandidates.length > 0) {
    const cand = pendingIceCandidates.shift();
    try {
      await peerConnection.addIceCandidate(new RTCIceCandidate(cand));
    } catch (e) {
      // Queued candidate add error
    }
  }
};

/**
 * Clean up remote video and peer connection
 */
const cleanupPeerConnection = () => {
  if (peerConnection) {
    try {
      peerConnection.close();
    } catch (e) {}
    peerConnection = null;
  }
  pendingIceCandidates = [];

  const remoteVideo = document.getElementById('remote-video');
  if (remoteVideo) {
    remoteVideo.srcObject = null;
    remoteVideo.classList.add('d-none');
  }

  const remoteFallback = document.getElementById('remote-video-fallback');
  if (remoteFallback) remoteFallback.classList.remove('d-none');

  const remoteMicIndicator = document.getElementById('remote-mic-indicator');
  if (remoteMicIndicator) remoteMicIndicator.innerHTML = '<i class="fa-solid fa-microphone-slash text-muted"></i>';

  const remoteCamIndicator = document.getElementById('remote-cam-indicator');
  if (remoteCamIndicator) remoteCamIndicator.innerHTML = '<i class="fa-solid fa-video-slash text-muted"></i>';
};

/**
 * Setup Control Dock (Mic, Video, Screen Share, Chat, Recording, End Call)
 */
const setupControlDockListeners = () => {
  // Mic Toggle
  const micBtn = document.getElementById('btn-toggle-mic');
  const micIndicator = document.getElementById('local-mic-indicator');

  if (micBtn) {
    micBtn.addEventListener('click', () => {
      if (!localStream) {
        showToast('Microphone stream is not available.', 'warning');
        return;
      }
      isAudioMuted = !isAudioMuted;
      localStream.getAudioTracks().forEach((t) => (t.enabled = !isAudioMuted));

      micBtn.innerHTML = isAudioMuted ? '<i class="fa-solid fa-microphone-slash"></i>' : '<i class="fa-solid fa-microphone"></i>';
      micBtn.classList.toggle('btn-danger-call', isAudioMuted);

      if (micIndicator) {
        micIndicator.innerHTML = isAudioMuted
          ? '<i class="fa-solid fa-microphone-slash text-danger"></i>'
          : '<i class="fa-solid fa-microphone text-success"></i>';
      }

      if (activeSocket) {
        activeSocket.emit('media-toggle', {
          roomId,
          kind: 'audio',
          enabled: !isAudioMuted,
          userName: currentUser.name,
        });
      }

      showToast(isAudioMuted ? 'Microphone muted' : 'Microphone unmuted', 'info');
    });
  }

  // Camera Toggle
  const videoBtn = document.getElementById('btn-toggle-video');
  const camIndicator = document.getElementById('local-cam-indicator');
  const localVideo = document.getElementById('local-video');
  const localFallback = document.getElementById('local-video-fallback');

  if (videoBtn) {
    videoBtn.addEventListener('click', () => {
      if (!localStream) {
        showToast('Camera stream is not available.', 'warning');
        return;
      }
      isVideoMuted = !isVideoMuted;
      localStream.getVideoTracks().forEach((t) => (t.enabled = !isVideoMuted));

      videoBtn.innerHTML = isVideoMuted ? '<i class="fa-solid fa-video-slash"></i>' : '<i class="fa-solid fa-video"></i>';
      videoBtn.classList.toggle('btn-danger-call', isVideoMuted);

      if (camIndicator) {
        camIndicator.innerHTML = isVideoMuted
          ? '<i class="fa-solid fa-video-slash text-danger"></i>'
          : '<i class="fa-solid fa-video text-success"></i>';
      }

      if (localVideo) localVideo.classList.toggle('d-none', isVideoMuted);
      if (localFallback) localFallback.classList.toggle('d-none', !isVideoMuted);

      if (activeSocket) {
        activeSocket.emit('media-toggle', {
          roomId,
          kind: 'video',
          enabled: !isVideoMuted,
          userName: currentUser.name,
        });
      }

      showToast(isVideoMuted ? 'Camera disabled' : 'Camera enabled', 'info');
    });
  }

  // Screen Share Toggle
  const screenBtn = document.getElementById('btn-screen-share');
  if (screenBtn) {
    screenBtn.addEventListener('click', toggleScreenShare);
  }

  // Raise Hand Toggle
  const handBtn = document.getElementById('btn-raise-hand');
  if (handBtn) {
    handBtn.addEventListener('click', () => {
      isHandRaised = !isHandRaised;
      handBtn.classList.toggle('btn-active', isHandRaised);
      if (activeSocket) {
        activeSocket.emit('raise-hand', {
          roomId,
          userName: currentUser.name,
          isRaised: isHandRaised,
        });
      }
      showToast(isHandRaised ? 'You raised your hand' : 'Hand lowered', 'info');
    });
  }

  // In-call Chat Toggle
  const chatToggleBtn = document.getElementById('btn-toggle-chat');
  const chatDrawer = document.getElementById('interview-chat-drawer');
  if (chatToggleBtn && chatDrawer) {
    chatToggleBtn.addEventListener('click', () => {
      chatDrawer.classList.toggle('hidden');
    });
  }

  // Send Chat Message
  const chatForm = document.getElementById('interview-chat-form');
  if (chatForm) {
    chatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const input = document.getElementById('chat-input-field');
      const text = input ? input.value.trim() : '';
      if (!text) return;

      if (activeSocket) {
        activeSocket.emit('interview-chat-message', {
          roomId,
          message: text,
          senderName: currentUser.name,
          senderRole: currentUser.role,
        });
      }
      if (input) input.value = '';
    });
  }

  // Recording Toggle
  const recordBtn = document.getElementById('btn-record-call');
  if (recordBtn) {
    recordBtn.addEventListener('click', toggleCallRecording);
  }

  // End Call Button
  const endCallBtn = document.getElementById('btn-end-call');
  if (endCallBtn) {
    endCallBtn.addEventListener('click', () => {
      if (confirm('Are you sure you want to leave this interview session?')) {
        leaveRoomAndExit();
      }
    });
  }

  // Window unload cleanup
  window.addEventListener('beforeunload', () => {
    leaveRoomAndExit();
  });
};

/**
 * Screen Sharing handler
 */
const toggleScreenShare = async () => {
  const screenBtn = document.getElementById('btn-screen-share');
  if (!isScreenSharing) {
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const screenTrack = screenStream.getVideoTracks()[0];

      if (peerConnection) {
        const sender = peerConnection.getSenders().find((s) => s.track && s.track.kind === 'video');
        if (sender) sender.replaceTrack(screenTrack);
      }

      const localVideo = document.getElementById('local-video');
      if (localVideo) localVideo.srcObject = screenStream;

      isScreenSharing = true;
      if (screenBtn) screenBtn.classList.add('btn-active');

      screenTrack.onended = () => {
        revertCameraStream();
      };
    } catch (e) {
      // Screen share canceled
    }
  } else {
    revertCameraStream();
  }
};

const revertCameraStream = () => {
  if (localStream) {
    const videoTrack = localStream.getVideoTracks()[0];
    if (peerConnection) {
      const sender = peerConnection.getSenders().find((s) => s.track && s.track.kind === 'video');
      if (sender && videoTrack) sender.replaceTrack(videoTrack);
    }
    const localVideo = document.getElementById('local-video');
    if (localVideo) localVideo.srcObject = localStream;
  }
  isScreenSharing = false;
  const screenBtn = document.getElementById('btn-screen-share');
  if (screenBtn) screenBtn.classList.remove('btn-active');
};

/**
 * Call recording functionality
 */
const toggleCallRecording = () => {
  const recordBtn = document.getElementById('btn-record-call');
  if (!mediaRecorder || mediaRecorder.state === 'inactive') {
    if (!localStream) {
      showToast('No active camera/microphone stream to record.', 'warning');
      return;
    }
    recordedChunks = [];
    try {
      mediaRecorder = new MediaRecorder(localStream, { mimeType: 'video/webm' });
    } catch (e) {
      mediaRecorder = new MediaRecorder(localStream);
    }

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) recordedChunks.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(recordedChunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `interview_${roomId}_recording.webm`;
      a.click();
      showToast('Interview recording downloaded successfully.', 'success');
      if (recordBtn) recordBtn.classList.remove('btn-danger-call');
    };

    mediaRecorder.start();
    showToast('Call recording started.', 'info');
    if (recordBtn) recordBtn.classList.add('btn-danger-call');
  } else {
    mediaRecorder.stop();
    showToast('Finalizing and saving recording...', 'info');
  }
};

/**
 * Clean up resources and leave room
 */
const leaveRoomAndExit = () => {
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  if (peerConnection) {
    try {
      peerConnection.close();
    } catch (e) {}
    peerConnection = null;
  }
  if (activeSocket) {
    try {
      activeSocket.disconnect();
    } catch (e) {}
    activeSocket = null;
  }
  if (callTimerInterval) {
    clearInterval(callTimerInterval);
  }
  Auth.redirectToRoleDashboard(currentUser.role);
};

/**
 * Append chat message to In-Call drawer
 */
const appendChatMessage = ({ message, senderName, senderRole, timestamp }) => {
  const container = document.getElementById('chat-messages-container');
  if (!container) return;

  const isMine = senderName === currentUser.name;
  const bubble = document.createElement('div');
  bubble.className = `chat-bubble ${isMine ? 'mine' : 'theirs'}`;

  const timeStr = new Date(timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const roleBadgeClass = senderRole === 'recruiter' || senderRole === 'hr' ? 'badge-glass-purple' : 'badge-glass-cyan';

  bubble.innerHTML = `
    <div style="font-size:0.75rem;opacity:0.85;margin-bottom:2px;">
      ${senderName} <span class="badge ${roleBadgeClass}" style="font-size:0.65rem;">${senderRole || 'peer'}</span>
    </div>
    <div>${message}</div>
    <div style="font-size:0.68rem;opacity:0.65;text-align:right;margin-top:2px;">${timeStr}</div>
  `;

  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
};

/**
 * Start call elapsed timer
 */
const startCallTimer = () => {
  if (callTimerInterval) {
    clearInterval(callTimerInterval);
    callTimerInterval = null;
  }
  callStartTime = Date.now();
  const timerEl = document.getElementById('call-timer-badge');
  callTimerInterval = setInterval(() => {
    const elapsed = Math.floor((Date.now() - callStartTime) / 1000);
    const m = Math.floor(elapsed / 60).toString().padStart(2, '0');
    const s = (elapsed % 60).toString().padStart(2, '0');
    if (timerEl) timerEl.textContent = `${m}:${s}`;
  }, 1000);
};
