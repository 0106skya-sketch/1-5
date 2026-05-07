/* ===== 데이터 저장소 ===== */
const storage = {
    entries: JSON.parse(localStorage.getItem('entries')) || [],
    posts: JSON.parse(localStorage.getItem('posts')) || [],
    drawings: JSON.parse(localStorage.getItem('drawings')) || [],
    calendar: localStorage.getItem('calendar') || '',
};

/* ===== 현재 상태 ===== */
let currentDrawingId = null;
let drawMode = 'brush';
let isDrawing = false;
let currentEntryCategory = 'all';
let currentEntrySearchTerm = '';
let currentPostSearchTerm = '';
let currentDrawingSearchTerm = '';
let commentVisibility = {};

const allowedNames = [
    '이태희 선생님',
    '강보성','고윤영','김강산','김나은','김나린','김나현','김민서','김민재','김서준','김재율','김주은',
    '류소율','서유주','안지우','양희건','연소율','오병우','윤채원','이경주','이다은','이루다',
    '이예빈','이준영','인수진','장현우','정원재','정윤환','채원우','최영웅','황다인'
];
const ADMIN_OVERRIDE_NAMES = ['이태희 선생님', '이루다', '양희건', '양희선'];
const AUTH_USERS_KEY = 'authUsers';
const AUTH_CURRENT_KEY = 'authCurrentUser';

function isAdminUser(user) {
    return user && ADMIN_OVERRIDE_NAMES.includes(user.displayName);
}

function canModifyPost(post) {
    const currentUser = getCurrentUser();
    if (!currentUser) return false;
    return currentUser.displayName === post.createdBy || isAdminUser(currentUser);
}

function canDeleteComment(comment) {
    const currentUser = getCurrentUser();
    if (!currentUser) return false;
    return currentUser.displayName === comment.author || isAdminUser(currentUser);
}

function getStoredUsers() {
    return JSON.parse(localStorage.getItem(AUTH_USERS_KEY) || '[]');
}

function saveStoredUsers(users) {
    localStorage.setItem(AUTH_USERS_KEY, JSON.stringify(users));
}

function getCurrentUser() {
    return JSON.parse(localStorage.getItem(AUTH_CURRENT_KEY) || 'null');
}

function setCurrentUser(user) {
    localStorage.setItem(AUTH_CURRENT_KEY, JSON.stringify(user));
}

function clearCurrentUser() {
    localStorage.removeItem(AUTH_CURRENT_KEY);
}

function showAuthOverlay(show) {
    const overlay = document.getElementById('authOverlay');
    const main = document.getElementById('mainContent');
    if (overlay) {
        overlay.style.display = show ? 'flex' : 'none';
    }
    if (main) {
        main.style.filter = show ? 'blur(3px)' : 'none';
        main.style.pointerEvents = show ? 'none' : 'auto';
        main.style.userSelect = show ? 'none' : 'auto';
    }
}

function setAuthPanel(panel) {
    document.getElementById('loginPanel').classList.toggle('active', panel === 'login');
    document.getElementById('registerPanel').classList.toggle('active', panel === 'register');
    document.getElementById('authLoginTab').classList.toggle('active', panel === 'login');
    document.getElementById('authRegisterTab').classList.toggle('active', panel === 'register');
    showAuthError('');
}

function showAuthError(message) {
    const error = document.getElementById('authError');
    if (error) {
        error.textContent = message;
    }
}

function registerUser() {
    const id = document.getElementById('registerId').value.trim();
    const password = document.getElementById('registerPassword').value;
    const displayName = document.getElementById('registerName').value;

    if (!id || !password || !displayName) {
        showAuthError('모든 항목을 정확히 입력해주세요.');
        return;
    }

    if (!allowedNames.includes(displayName)) {
        showAuthError('유효한 본명을 선택해주세요.');
        return;
    }

    const users = getStoredUsers();
    if (users.some(user => user.id === id)) {
        showAuthError('이미 사용 중인 아이디입니다. 다른 아이디를 선택하세요.');
        return;
    }

    const newUser = { id, password, displayName };
    users.push(newUser);
    saveStoredUsers(users);
    setCurrentUser({ id, displayName });
    applyLoginState({ id, displayName });
    showAuthOverlay(false);
}

function loginUser() {
    const id = document.getElementById('loginId').value.trim();
    const password = document.getElementById('loginPassword').value;

    if (!id || !password) {
        showAuthError('아이디와 비밀번호를 입력해주세요.');
        return;
    }

    const users = getStoredUsers();
    const user = users.find(item => item.id === id && item.password === password);
    if (!user) {
        showAuthError('아이디 또는 비밀번호가 올바르지 않습니다.');
        return;
    }

    setCurrentUser({ id: user.id, displayName: user.displayName });
    applyLoginState(user);
    showAuthOverlay(false);
}

function logoutUser() {
    clearCurrentUser();
    setAuthButtons(false);
    updateStatus('로그아웃되었습니다. 다시 로그인해주세요.');
    renderCalendarEvents([]);
    showAuthOverlay(true);
}

function applyLoginState(user) {
    updateStatus(`${user.displayName}님, 시스템에 로그인되었습니다.`);
    setAuthButtons(true);
}

function loadCurrentUser() {
    const currentUser = getCurrentUser();
    if (currentUser && currentUser.id && currentUser.displayName) {
        applyLoginState(currentUser);
        showAuthOverlay(false);
        return;
    }
    setAuthButtons(false);
    showAuthOverlay(true);
}

function updateStatus(message) {
    const status = document.getElementById('statusText');
    if (status) {
        status.textContent = message;
    }
}

function setAuthButtons(isLoggedIn) {
    document.getElementById('openLoginBtn').style.display = isLoggedIn ? 'none' : 'inline-flex';
    document.getElementById('logoutBtn').style.display = isLoggedIn ? 'inline-flex' : 'none';
}

function renderAdminUserList() {
    let users = getStoredUsers();
    const container = document.getElementById('adminUserList');
    if (!container) return;

    // 중복된 본명의 이전 계정 삭제
    const displayNameMap = {};
    const usersToKeep = [];
    
    users.forEach(user => {
        if (!displayNameMap[user.displayName]) {
            displayNameMap[user.displayName] = user;
            usersToKeep.push(user);
        } else {
            // 같은 본명이 있으면 id가 더 큰 것(최신)을 유지
            const existing = displayNameMap[user.displayName];
            if (user.id > existing.id) {
                usersToKeep.splice(usersToKeep.indexOf(existing), 1);
                displayNameMap[user.displayName] = user;
                usersToKeep.push(user);
            }
        }
    });

    // 중복이 있었으면 저장소 업데이트
    if (usersToKeep.length < users.length) {
        saveStoredUsers(usersToKeep);
        users = usersToKeep;
    }

    if (users.length === 0) {
        container.innerHTML = '<div class="calendar-empty">등록된 회원이 없습니다.</div>';
        return;
    }

    const sortedUsers = users.slice().sort((a, b) => {
        return a.displayName.localeCompare(b.displayName, 'ko');
    });

    container.innerHTML = sortedUsers.map(user => {
        return `<div class="admin-user-item"><strong>아이디:</strong> ${escapeHtml(user.id)} <strong>비밀번호:</strong> ${escapeHtml(user.password)} <strong>본명:</strong> ${escapeHtml(user.displayName)}</div>`;
    }).join('');
}

function handleAdminClick() {
    const password = prompt('관리자 비밀번호를 입력하세요:');
    if (password === '2010') {
        showAdminOverlay();
    } else {
        alert('비밀번호가 틀렸습니다.');
    }
}

function showAdminOverlay() {
    renderAdminUserList();
    document.getElementById('adminOverlay').style.display = 'flex';
}

function hideAdminOverlay() {
    document.getElementById('adminOverlay').style.display = 'none';
}

function renderCalendarEvents(events = []) {
    const container = document.getElementById('calendarEvents');
    if (!container) return;

    if (events.length === 0) {
        container.innerHTML = '<div class="calendar-empty">일정 데이터가 없습니다.</div>';
        return;
    }

    container.innerHTML = `
        <div class="calendar-events-header">
            <h3>일정 목록</h3>
            <p>최근 10개 일정을 표시합니다.</p>
        </div>
        <ul class="calendar-events-list">
            ${events.map(event => {
                const start = event.start?.dateTime || event.start?.date || '';
                const end = event.end?.dateTime || event.end?.date || '';
                const time = start ? `${escapeHtml(start)}${end ? ` ~ ${escapeHtml(end)}` : ''}` : '시간 없음';
                return `
                    <li class="calendar-event-item">
                        <strong>${escapeHtml(event.summary || '제목 없음')}</strong>
                        <span>${time}</span>
                    </li>`;
            }).join('')}
        </ul>`;
}

/* ===== 캔버스 설정 ===== */
const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

// 캔버스 크기 설정
function resizeCanvas() {
    const rect = canvas.parentElement.getBoundingClientRect();
    canvas.width = rect.width;
    canvas.height = 400;
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

/* ===== 백과사전 함수들 ===== */

/* 카테고리 필터링 */
function filterEntriesByCategory(btn) {
    // 모든 카테고리 버튼에서 active 제거
    document.querySelectorAll('#entryCategoryContainer .category-btn').forEach(b => {
        b.classList.remove('active');
    });
    
    // 클릭된 버튼에 active 추가
    btn.classList.add('active');
    
    // 선택된 카테고리 저장
    currentEntryCategory = btn.dataset.category;
    
    // 검색창 초기화하고 re-render
    document.getElementById('entrySearch').value = '';
    currentEntrySearchTerm = '';
    renderEntries();
}

/* 검색 기능 */
function searchEntries() {
    currentEntrySearchTerm = document.getElementById('entrySearch').value;
    renderEntries();
}

/* 게시판 검색 함수 */
function searchPosts() {
    currentPostSearchTerm = document.getElementById('postSearch').value;
    renderPosts();
}

/* 그림판 검색 함수 */
function searchDrawings() {
    currentDrawingSearchTerm = document.getElementById('drawingSearch').value;
    renderGallery();
}

function openEntryModal() {
    document.getElementById('entryModal').classList.add('active');
    document.getElementById('entryTitle').value = '';
    document.getElementById('entryCategory').value = 'all';
    document.getElementById('entryEditor').innerHTML = '';
    currentDrawingId = null;
}

function closeEntryModal() {
    document.getElementById('entryModal').classList.remove('active');
}

function saveEntry() {
    const title = document.getElementById('entryTitle').value.trim();
    const category = document.getElementById('entryCategory').value;
    const content = document.getElementById('entryEditor').innerHTML;
    const currentUser = getCurrentUser();

    if (!currentUser) {
        alert('로그인이 필요합니다.');
        return;
    }

    if (!title) {
        alert('제목을 입력해주세요');
        return;
    }

    if (currentDrawingId) {
        // 수정
        const idx = storage.entries.findIndex(e => e.id === currentDrawingId);
        if (idx !== -1) {
            storage.entries[idx] = {
                ...storage.entries[idx],
                title,
                category,
                content,
                updatedBy: currentUser.displayName,
                modifiedDate: new Date().toLocaleDateString('ko-KR')
            };
        }
    } else {
        // 추가
        const entry = {
            id: Date.now(),
            title,
            category,
            content,
            date: new Date().toLocaleDateString('ko-KR'),
            createdBy: currentUser.displayName,
            updatedBy: currentUser.displayName,
            modifiedDate: new Date().toLocaleDateString('ko-KR')
        };
        storage.entries.push(entry);
    }

    localStorage.setItem('entries', JSON.stringify(storage.entries));
    closeEntryModal();
    renderEntries();
}

function renderEntries() {
    const container = document.getElementById('entriesScroll');
    container.innerHTML = '';
    
    // 카테고리와 검색어로 필터링
    let filtered = storage.entries.filter(entry => {
        const categoryMatch = currentEntryCategory === 'all' || entry.category === currentEntryCategory;
        const searchMatch = entry.title.toLowerCase().includes(currentEntrySearchTerm.toLowerCase()) ||
                           entry.content.toLowerCase().includes(currentEntrySearchTerm.toLowerCase());
        return categoryMatch && searchMatch;
    });
    
    if (filtered.length === 0) {
        container.innerHTML = '<div style="padding: 2rem; text-align: center; color: #a1a1a6;">검색 결과가 없습니다</div>';
        return;
    }
    
    filtered.forEach(entry => {
        const createdBy = escapeHtml(entry.createdBy || '알 수 없음');
        const updatedBy = escapeHtml(entry.updatedBy || createdBy);
        const modifiedDate = escapeHtml(entry.modifiedDate || entry.date || '');

        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <div class="card-header">
                <h3 class="card-title">${escapeHtml(entry.title)}</h3>
                <div class="card-actions">
                    <button class="card-btn" onclick="editEntry(${entry.id})" title="수정">✎</button>
                    <button class="card-btn" onclick="deleteEntry(${entry.id})" title="삭제">✕</button>
                </div>
            </div>
            <div class="card-meta">작성자: ${createdBy} · 수정자: ${updatedBy} · 수정일: ${modifiedDate}</div>
            <div class="card-content">${entry.content}</div>
        `;
        container.appendChild(card);
    });
}

function editEntry(id) {
    const entry = storage.entries.find(e => e.id === id);
    if (!entry) return;

    document.getElementById('entryTitle').value = entry.title;
    document.getElementById('entryCategory').value = entry.category;
    document.getElementById('entryEditor').innerHTML = entry.content;

    currentDrawingId = id;
    document.getElementById('entryModal').classList.add('active');
}

function deleteEntry(id) {
    if (confirm('정말 삭제하시겠습니까?')) {
        storage.entries = storage.entries.filter(e => e.id !== id);
        localStorage.setItem('entries', JSON.stringify(storage.entries));
        renderEntries();
    }
}

/* ===== 게시판 함수들 ===== */
function openPostModal() {
    document.getElementById('postModal').classList.add('active');
    document.getElementById('postTitle').value = '';
    document.getElementById('postContent').value = '';
    currentDrawingId = null;
}

function closePostModal() {
    document.getElementById('postModal').classList.remove('active');
}

function savePost() {
    const title = document.getElementById('postTitle').value.trim();
    const content = document.getElementById('postContent').value.trim();
    const currentUser = getCurrentUser();

    if (!currentUser) {
        alert('로그인이 필요합니다.');
        return;
    }

    if (!title || !content) {
        alert('제목과 내용을 입력해주세요');
        return;
    }

    if (currentDrawingId) {
        // 수정
        const idx = storage.posts.findIndex(p => p.id === currentDrawingId);
        if (idx !== -1) {
            storage.posts[idx] = {
                ...storage.posts[idx],
                title,
                content,
                updatedBy: currentUser.displayName,
                modifiedDate: new Date().toLocaleDateString('ko-KR')
            };
        }
    } else {
        // 추가
        const post = {
            id: Date.now(),
            title,
            content,
            date: new Date().toLocaleDateString('ko-KR'),
            createdBy: currentUser.displayName,
            updatedBy: currentUser.displayName,
            modifiedDate: new Date().toLocaleDateString('ko-KR'),
            comments: []
        };
        storage.posts.push(post);
    }

    localStorage.setItem('posts', JSON.stringify(storage.posts));
    closePostModal();
    renderPosts();
}

function renderPosts() {
    const container = document.getElementById('postsScroll');
    container.innerHTML = '';
    
    // 검색어로 필터링
    let filtered = storage.posts.filter(post => {
        return post.title.toLowerCase().includes(currentPostSearchTerm.toLowerCase()) ||
               post.content.toLowerCase().includes(currentPostSearchTerm.toLowerCase());
    });
    
    if (filtered.length === 0) {
        container.innerHTML = '<div style="padding: 2rem; text-align: center; color: #a1a1a6;">검색 결과가 없습니다</div>';
        return;
    }
    
    const currentUser = getCurrentUser();

    filtered.forEach(post => {
        const createdBy = escapeHtml(post.createdBy || '알 수 없음');
        const updatedBy = escapeHtml(post.updatedBy || createdBy);
        const modifiedDate = escapeHtml(post.modifiedDate || post.date || '');
        const isCommentsOpen = commentVisibility[post.id];
        const commentToggleLabel = isCommentsOpen ? '댓글 숨기기' : '댓글 보기';
        const canModify = canModifyPost(post);

        const commentsHtml = post.comments && post.comments.length > 0
            ? post.comments.map((comment, idx) => {
                const deleteButton = canDeleteComment(comment)
                    ? `<button class="comment-delete-btn" onclick="deleteComment(${post.id}, ${idx})" title="삭제">✕</button>`
                    : '';
                return `
                    <div class="comment-item">
                        <div class="comment-header">
                            <strong>${escapeHtml(comment.author)}</strong>
                            <span class="comment-date">${escapeHtml(comment.date)}</span>
                            ${deleteButton}
                        </div>
                        <div class="comment-content">${escapeHtml(comment.text)}</div>
                    </div>
                `;
            }).join('')
            : '<div style="color: #a1a1a6; font-size: 0.9rem;">댓글이 없습니다</div>';

        const actionButtons = canModify
            ? `
                <button class="card-btn" onclick="editPost(${post.id})" title="수정">✎</button>
                <button class="card-btn" onclick="deletePost(${post.id})" title="삭제">✕</button>
            `
            : '';

        const card = document.createElement('div');
        card.className = 'card';
        card.innerHTML = `
            <div class="card-header">
                <h3 class="card-title">${escapeHtml(post.title)}</h3>
                <div class="card-actions">
                    ${actionButtons}
                </div>
            </div>
            <div class="card-meta">작성자: ${createdBy} · 수정자: ${updatedBy} · 수정일: ${modifiedDate}</div>
            <div class="card-content">${escapeHtml(post.content)}</div>
            <small style="color: #999;">${post.date}</small>
            <div class="comments-section">
                <div class="comments-summary">
                    <span class="comments-title">댓글 (${post.comments ? post.comments.length : 0})</span>
                    <button class="comment-toggle-btn" onclick="toggleCommentSection(${post.id})">${commentToggleLabel}</button>
                </div>
                <div id="commentsWrapper_${post.id}" class="comments-wrapper ${isCommentsOpen ? 'expanded' : 'collapsed'}">
                    <div class="comments-list">
                        ${commentsHtml}
                    </div>
                    <div class="comment-input-group">
                        <input type="text" class="comment-input" placeholder="댓글을 입력하세요..." id="commentInput_${post.id}">
                        <button class="comment-submit-btn" onclick="addComment(${post.id})">작성</button>
                    </div>
                </div>
            </div>
        `;
        container.appendChild(card);
    });
}

function editPost(id) {
    const post = storage.posts.find(p => p.id === id);
    if (!post) return;
    if (!canModifyPost(post)) {
        alert('수정 권한이 없습니다. 본인 글이거나 관리자만 수정할 수 있습니다.');
        return;
    }

    document.getElementById('postTitle').value = post.title;
    document.getElementById('postContent').value = post.content;
    currentDrawingId = id;
    document.getElementById('postModal').classList.add('active');
}

function deletePost(id) {
    const post = storage.posts.find(p => p.id === id);
    if (!post) return;
    if (!canModifyPost(post)) {
        alert('삭제 권한이 없습니다. 본인 글이거나 관리자만 삭제할 수 있습니다.');
        return;
    }

    if (confirm('정말 삭제하시겠습니까?')) {
        storage.posts = storage.posts.filter(p => p.id !== id);
        localStorage.setItem('posts', JSON.stringify(storage.posts));
        renderPosts();
    }
}

function addComment(postId) {
    const currentUser = getCurrentUser();
    if (!currentUser) {
        alert('댓글을 작성하려면 로그인이 필요합니다.');
        return;
    }

    const input = document.getElementById(`commentInput_${postId}`);
    const text = input.value.trim();

    if (!text) {
        alert('댓글 내용을 입력해주세요');
        return;
    }

    const post = storage.posts.find(p => p.id === postId);
    if (!post) return;

    if (!post.comments) {
        post.comments = [];
    }

    post.comments.push({
        author: currentUser.displayName,
        text: text,
        date: new Date().toLocaleDateString('ko-KR')
    });

    localStorage.setItem('posts', JSON.stringify(storage.posts));
    renderPosts();
}

function deleteComment(postId, commentIndex) {
    if (confirm('댓글을 삭제하시겠습니까?')) {
        const post = storage.posts.find(p => p.id === postId);
        if (post && post.comments) {
            post.comments.splice(commentIndex, 1);
            localStorage.setItem('posts', JSON.stringify(storage.posts));
            renderPosts();
        }
    }
}

function toggleCommentSection(postId) {
    commentVisibility[postId] = !commentVisibility[postId];
    renderPosts();
}

/* ===== 드로잉 함수들 ===== */
function setDrawMode(mode) {
    drawMode = mode;
    document.getElementById('brushBtn').classList.remove('active');
    document.getElementById('highlightBtn').classList.remove('active');

    if (mode === 'brush') {
        document.getElementById('brushBtn').classList.add('active');
    } else {
        document.getElementById('highlightBtn').classList.add('active');
    }
}

function clearCanvas() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
}

function saveDrawing() {
    const title = document.getElementById('drawingTitle').value.trim() || `그림 ${Date.now()}`;
    const dataUrl = canvas.toDataURL('image/png');
    const currentUser = getCurrentUser();

    if (!currentUser) {
        alert('로그인이 필요합니다.');
        return;
    }

    const drawing = {
        id: Date.now(),
        title,
        image: dataUrl,
        date: new Date().toLocaleDateString('ko-KR'),
        createdBy: currentUser.displayName,
        updatedBy: currentUser.displayName,
        modifiedDate: new Date().toLocaleDateString('ko-KR')
    };

    storage.drawings.push(drawing);
    localStorage.setItem('drawings', JSON.stringify(storage.drawings));

    document.getElementById('drawingTitle').value = '';
    renderGallery();
}

function renderGallery() {
    const container = document.getElementById('drawingsScroll');
    container.innerHTML = '';

    // 검색어로 필터링
    let filtered = storage.drawings.filter(drawing => {
        return drawing.title.toLowerCase().includes(currentDrawingSearchTerm.toLowerCase());
    });
    
    if (filtered.length === 0) {
        container.innerHTML = '<div style="padding: 2rem; text-align: center; color: #a1a1a6;">검색 결과가 없습니다</div>';
        return;
    }

    filtered.forEach(drawing => {
        const createdBy = escapeHtml(drawing.createdBy || '알 수 없음');
        const updatedBy = escapeHtml(drawing.updatedBy || createdBy);
        const modifiedDate = escapeHtml(drawing.modifiedDate || drawing.date || '');

        const card = document.createElement('div');
        card.className = 'drawing-card';

        const img = document.createElement('img');
        img.src = drawing.image;
        img.style.cursor = 'pointer';
        img.onclick = () => loadDrawing(drawing.id);

        const info = document.createElement('div');
        info.className = 'drawing-card-info';

        const title = document.createElement('span');
        title.className = 'drawing-card-title';
        title.textContent = escapeHtml(drawing.title);

        const meta = document.createElement('span');
        meta.className = 'drawing-card-meta';
        meta.textContent = `작성자: ${createdBy} · 수정자: ${updatedBy} · 수정일: ${modifiedDate}`;

        const deleteBtn = document.createElement('button');
        deleteBtn.className = 'drawing-card-delete';
        deleteBtn.textContent = '✕';
        deleteBtn.onclick = (e) => {
            e.stopPropagation();
            if (confirm('정말 삭제하시겠습니까?')) {
                storage.drawings = storage.drawings.filter(d => d.id !== drawing.id);
                localStorage.setItem('drawings', JSON.stringify(storage.drawings));
                renderGallery();
            }
        };

        info.appendChild(title);
        info.appendChild(meta);
        info.appendChild(deleteBtn);

        card.appendChild(img);
        card.appendChild(info);
        container.appendChild(card);
    });
}

function loadDrawing(id) {
    const drawing = storage.drawings.find(d => d.id === id);
    if (!drawing) return;

    const img = new Image();
    img.onload = () => {
        clearCanvas();
        ctx.drawImage(img, 0, 0);
    };
    img.src = drawing.image;
}

/* ===== 캔버스 이벤트 ===== */
canvas.addEventListener('mousedown', (e) => {
    isDrawing = true;
    const pos = getCanvasPos(e);
    const color = document.getElementById('drawColor').value;
    const size = document.getElementById('brushSize').value;

    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (drawMode === 'brush') {
        ctx.beginPath();
        ctx.moveTo(pos.x, pos.y);
    }
});

canvas.addEventListener('mousemove', (e) => {
    if (!isDrawing) return;

    const pos = getCanvasPos(e);

    if (drawMode === 'brush') {
        ctx.lineTo(pos.x, pos.y);
        ctx.stroke();
    }
});

canvas.addEventListener('mouseup', () => {
    isDrawing = false;
    ctx.closePath();
});

canvas.addEventListener('mouseleave', () => {
    isDrawing = false;
});

/* ===== 텍스트 에디터 함수들 ===== */
function formatText(command) {
    document.execCommand(command, false, null);
    document.getElementById('entryEditor').focus();
}

function insertImage() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            const editor = document.getElementById('entryEditor');
            const img = document.createElement('img');
            img.src = event.target.result;
            img.style.maxWidth = '100%';
            img.style.marginTop = '0.5rem';
            editor.appendChild(img);
        };
        reader.readAsDataURL(file);
    };
    input.click();
}

/* ===== 캔버스 좌표 계산 ===== */
function getCanvasPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
        x: event.clientX - rect.left,
        y: event.clientY - rect.top
    };
}

/* ===== 파일 업로드 ===== */
document.getElementById('uploadFile').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
        const img = new Image();
        img.onload = () => {
            clearCanvas();
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
});

/* ===== 캘린더 저장 ===== */
document.getElementById('calendarContent').addEventListener('blur', () => {
    const content = document.getElementById('calendarContent').textContent;
    localStorage.setItem('calendar', content);
});

/* ===== 모달 닫힘 ===== */
document.querySelectorAll('.modal-close').forEach(btn => {
    btn.addEventListener('click', (e) => {
        e.target.closest('.modal').classList.remove('active');
    });
});

window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
});

/* ===== 유틸리티 함수 ===== */
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/* ===== 초기 로드 ===== */
window.addEventListener('load', () => {
    renderEntries();
    renderPosts();
    renderGallery();

    if (storage.calendar) {
        document.getElementById('calendarContent').textContent = storage.calendar;
    }

    setDrawMode('brush');

    document.getElementById('openLoginBtn').addEventListener('click', () => { setAuthPanel('login'); showAuthOverlay(true); });
    document.getElementById('logoutBtn').addEventListener('click', logoutUser);
    document.getElementById('adminLabel').addEventListener('click', handleAdminClick);
    document.getElementById('adminCloseBtn').addEventListener('click', hideAdminOverlay);
    document.getElementById('authLoginTab').addEventListener('click', () => setAuthPanel('login'));
    document.getElementById('authRegisterTab').addEventListener('click', () => setAuthPanel('register'));
    document.getElementById('loginSubmit').addEventListener('click', loginUser);
    document.getElementById('registerSubmit').addEventListener('click', registerUser);

    setAuthButtons(false);
    loadCurrentUser();
    
    // 상단 네비게이션 높이 자동 조정
    updateNavbarSpacer();
    window.addEventListener('resize', updateNavbarSpacer);
    
    // 드래그 기능 초기화
    initDragScroll();
});

function updateNavbarSpacer() {
    const navbar = document.querySelector('.navbar');
    const spacer = document.getElementById('navbarSpacer');
    if (navbar && spacer) {
        const height = navbar.offsetHeight;
        spacer.style.height = `${height}px`;
        document.documentElement.style.setProperty('--navbar-height', `${height}px`);
    }
}

/* ===== 드래그 스크롤 기능 ===== */
function initDragScroll() {
    const scrollContainers = document.querySelectorAll('.scroll-container');
    
    scrollContainers.forEach(container => {
        let isDown = false;
        let startX;
        let scrollLeft;
        
        container.addEventListener('mousedown', (e) => {
            isDown = true;
            startX = e.pageX - container.offsetLeft;
            scrollLeft = container.scrollLeft;
            container.classList.add('dragging');
        });
        
        container.addEventListener('mouseleave', () => {
            isDown = false;
            container.classList.remove('dragging');
        });
        
        container.addEventListener('mouseup', () => {
            isDown = false;
            container.classList.remove('dragging');
        });
        
        container.addEventListener('mousemove', (e) => {
            if (!isDown) return;
            e.preventDefault();
            
            const x = e.pageX - container.offsetLeft;
            const walk = (x - startX) * 1.5; // 드래그 속도 배수
            container.scrollLeft = scrollLeft - walk;
        });
    });
}

// 네비게이션 슬라이드 애니메이션
let lastScrollY = window.scrollY;
window.addEventListener('scroll', () => {
    const navbar = document.querySelector('.navbar');
    const currentScrollY = window.scrollY;
    if (currentScrollY > lastScrollY && currentScrollY > 50) {
        navbar.style.transform = 'translateY(-100%)';
    } else {
        navbar.style.transform = 'translateY(0)';
    }
    lastScrollY = currentScrollY;
});
