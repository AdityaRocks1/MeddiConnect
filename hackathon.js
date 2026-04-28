// ===== MEDIBOT WIDGET JAVASCRIPT =====
let medicalDB = JSON.parse(localStorage.getItem('mediconnect_db')) || {};
let currentUser = JSON.parse(localStorage.getItem('currentUser')) || null;
let authToken = localStorage.getItem('authToken') || null;

// WebRTC Variables
let localStream = null;
let remoteStream = null;
let peerConnection = null;
let signalingSocket = null;
const servers = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

document.addEventListener('DOMContentLoaded', () => {
    // 1. Navigation & Toggle Logic
    const navItems = document.querySelectorAll('.sidebar .nav-item');
    const views = document.querySelectorAll('.view-section');
    const widget = document.getElementById('medi-widget');
    const toggleBtn = document.getElementById('medi-toggle-btn');
    const inputBar = document.getElementById('chat-input-bar');

    toggleBtn.onclick = () => widget.classList.toggle('hidden');
    document.getElementById('close-widget').onclick = () => widget.classList.add('hidden');

    navItems.forEach(item => {
        item.onclick = () => {
            navItems.forEach(i => i.classList.remove('active'));
            item.classList.add('active');

            const target = item.dataset.view;
            views.forEach(v => v.classList.remove('active'));
            document.getElementById(`view-${target}`).classList.add('active');

            inputBar.style.display = (target === 'chat') ? 'flex' : 'none';
        };
    });

    // 2. Messaging Logic with Groq
    const sendBtn = document.getElementById('send-btn');
    const userInput = document.getElementById('user-input');
    const chatContainer = document.getElementById('chat-messages');

    function addMessage(text, sender) {
        const div = document.createElement('div');
        div.className = `message ${sender}-message`;
        div.innerText = text;
        chatContainer.appendChild(div);
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }

    async function handleSendMessage() {
        const text = userInput.value.trim();
        if (!text) return;

        addMessage(text, 'user');
        userInput.value = '';

        // Check for call commands
        if (text.toLowerCase().includes('call doctor') || text.toLowerCase().includes('make a call')) {
            const phoneMatch = text.match(/\d{10,}/);
            if (phoneMatch) {
                handleCallCommand(phoneMatch[0]);
                return;
            } else {
                addMessage("Please provide a phone number. Example: 'Call doctor 9876543210'", 'bot');
                return;
            }
        }

        // Check for appointment commands
        if (text.toLowerCase().includes('book appointment') || text.toLowerCase().includes('appointment')) {
            showAppointmentModal();
            addMessage("Opening appointment booking form...", 'bot');
            return;
        }

        // Check for health records
        if (text.toLowerCase().includes('health records') || text.toLowerCase().includes('medical history')) {
            if (!currentUser) {
                addMessage("Please login to view health records", 'bot');
                showLoginModal();
            } else {
                loadHealthRecords();
                addMessage("Loading your health records...", 'bot');
            }
            return;
        }

        // Normal AI response
        const GROQ_API_KEY = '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';
        const API_URL = 'https://api.groq.com/openai/v1/chat/completions';

        try {
            const response = await fetch(API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${GROQ_API_KEY}`
                },
                body: JSON.stringify({
                    model: 'llama-3.3-70b-versatile',
                    messages: [{
                        role: 'system',
                        content: 'You are MediBot, a helpful medical assistant. Provide accurate health information and guide users to appropriate services. Always ask for symptoms before suggesting treatments.'
                    }, {
                        role: 'user',
                        content: text
                    }],
                    temperature: 0.7,
                    max_tokens: 1024
                })
            });

            const data = await response.json();
            
            if (data.choices && data.choices[0] && data.choices[0].message) {
                const reply = data.choices[0].message.content;
                addMessage(reply, 'bot');
            } else if (data.error) {
                addMessage(`API Error: ${data.error.message || 'Unknown error'}`, "bot");
            } else {
                addMessage("Sorry, I couldn't process your request. Please try again.", "bot");
            }
        } catch (e) {
            console.error("API Error:", e);
            addMessage("Network error. Please check your connection.", "bot");
        }
    }

    sendBtn.onclick = handleSendMessage;
    userInput.onkeydown = (e) => { if (e.key === 'Enter') handleSendMessage(); };

    // 3. Video Call & ID Logic
    document.getElementById('start-call').onclick = () => {
        startWebRTCCall();
    };

    document.getElementById('end-call').onclick = () => {
        endCall();
    };

    // 4. Chemist Portal Search
    document.getElementById('search-btn').onclick = () => {
        const queryID = document.getElementById('search-id').value.toUpperCase();
        const resultArea = document.getElementById('chemist-result');
        const data = medicalDB[queryID];

        if (data) {
            resultArea.innerHTML = `
                <div class="card-glass" style="background: white; color: black; margin-top:15px; border-left: 5px solid #2ecc71;">
                    <p><strong>Verified ID: ${data.id}</strong></p>
                    <p>Doctor: ${data.doctor}</p>
                    <hr style="margin: 10px 0;">
                    <p><strong>Approved Medicines:</strong></p>
                    <ul style="padding-left: 20px;">${data.medicines.map(m => `<li>${m}</li>`).join('')}</ul>
                    <button class="action-btn" style="background:#2ecc71; margin-top:10px;">Dispense Medicines</button>
                </div>
            `;
        } else {
            resultArea.innerHTML = `<p style="color: #ff4757; text-align: center; margin-top:10px;">No record found.</p>`;
        }
    };

    // 5. Settings Save
    document.getElementById('save-settings').onclick = () => {
        const key = document.getElementById('api-key').value.trim();
        if (key) {
            localStorage.setItem('groq_api_key', key);
            showNotification('API Key Saved!', 'success');
            document.getElementById('api-key').value = '';
            document.getElementById('api-key').placeholder = "API Key (Saved)";
        } else {
            showNotification('Please enter a valid API key.', 'error');
        }
    };

    // 6. Load saved API key
    const savedKey = localStorage.getItem('groq_api_key');
    if (savedKey) {
        document.getElementById('api-key').placeholder = "Groq API Key (Custom key saved)";
    }

    // 7. Initialize App
    initializeApp();
    
    // 8. Setup Department Navigation
    setupDepartmentNavigation();
    
    // 9. Setup Event Listeners for Main Buttons
    setupMainButtonListeners();
});

// ===== APPLICATION INITIALIZATION =====
async function initializeApp() {
    // Add login/logout button
    addAuthButton();
    
    // Create modals
    createModals();
    
    // Check authentication
    if (currentUser) {
        updateUIForLoggedInUser();
        loadDashboardData();
    }
}

function addAuthButton() {
    const navLinks = document.querySelector('.nav-link');
    const existingAuthBtn = document.getElementById('auth-button');
    
    if (!existingAuthBtn) {
        const authButton = document.createElement('li');
        authButton.innerHTML = `
            <i class="fa-solid ${currentUser ? 'fa-sign-out-alt' : 'fa-sign-in-alt'}"></i>
            <a href="#" id="auth-button">${currentUser ? 'Logout' : 'Login'}</a>
        `;
        navLinks.appendChild(authButton);
        
        document.getElementById('auth-button').addEventListener('click', (e) => {
            e.preventDefault();
            if (currentUser) {
                logoutUser();
            } else {
                showLoginModal();
            }
        });
    }
}
    // Appointment Modal
 
function setupAuthModal() {
    const modal = document.getElementById('loginModal');
    const closeBtn = modal.querySelector('.close-modal');
    const tabBtns = modal.querySelectorAll('.tab-btn');
    const forms = modal.querySelectorAll('.auth-form');
    
    closeBtn.onclick = () => hideModal('loginModal');
    
    tabBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            const tab = btn.dataset.tab;
            tabBtns.forEach(b => b.classList.remove('active'));
            forms.forEach(f => f.classList.remove('active'));
            btn.classList.add('active');
            document.getElementById(`${tab}-form`).classList.add('active');
        });
    });
    
    // Login submit
    document.getElementById('login-submit').addEventListener('click', async () => {
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;
        
        if (!email || !password) {
            showNotification('Please fill all fields', 'error');
            return;
        }
        
        // Mock login (replace with actual API call)
        const userData = {
            id: 'user_' + Date.now(),
            name: email.split('@')[0],
            email: email,
            phone: '9876543210',
            dob: '1990-01-01',
            bloodGroup: 'O+'
        };
        
        currentUser = userData;
        authToken = 'mock_token_' + Date.now();
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        localStorage.setItem('authToken', authToken);
        
        updateUIForLoggedInUser();
        hideModal('loginModal');
        showNotification('Login successful!', 'success');
        loadDashboardData();
    });
    
    // Register submit
    document.getElementById('register-submit').addEventListener('click', async () => {
        const name = document.getElementById('register-name').value;
        const email = document.getElementById('register-email').value;
        const password = document.getElementById('register-password').value;
        const phone = document.getElementById('register-phone').value;
        const dob = document.getElementById('register-dob').value;
        const bloodGroup = document.getElementById('register-blood-group').value;
        
        if (!name || !email || !password || !phone || !dob || !bloodGroup) {
            showNotification('Please fill all fields', 'error');
            return;
        }
        
        // Mock registration (replace with actual API call)
        const userData = {
            id: 'user_' + Date.now(),
            name: name,
            email: email,
            phone: phone,
            dob: dob,
            bloodGroup: bloodGroup
        };
        
        currentUser = userData;
        authToken = 'mock_token_' + Date.now();
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        localStorage.setItem('authToken', authToken);
        
        updateUIForLoggedInUser();
        hideModal('loginModal');
        showNotification('Registration successful!', 'success');
        loadDashboardData();
    });
}

function setupAppointmentModal() {
    const modal = document.getElementById('appointmentModal');
    const closeBtn = modal.querySelector('.close-modal');
    const form = document.getElementById('appointment-form');
    const departmentSelect = document.getElementById('appointment-department');
    const doctorSelect = document.getElementById('appointment-doctor');
    
    closeBtn.onclick = () => hideModal('appointmentModal');
    
    // Update doctors based on department
    departmentSelect.addEventListener('change', () => {
        const department = departmentSelect.value;
        doctorSelect.innerHTML = '<option value="">Select Doctor</option>';
        
        if (department) {
            const doctors = {
                'Cardiology': ['Dr. Rajesh Sharma (Cardiologist)', 'Dr. Priya Patel (Heart Specialist)'],
                'Neurology': ['Dr. Amit Verma (Neurologist)', 'Dr. Neha Singh (Neurosurgeon)'],
                'Orthopedics': ['Dr. Anil Gupta (Orthopedic Surgeon)', 'Dr. Sunita Reddy (Joint Specialist)'],
                'Pediatrics': ['Dr. Ravi Nair (Pediatrician)', 'Dr. Sneha Joshi (Child Specialist)'],
                'Dermatology': ['Dr. Sanjay Mehta (Dermatologist)', 'Dr. Priyanka Desai (Skin Specialist)'],
                'General': ['Dr. Vikram Singh (General Physician)', 'Dr. Anjali Kapoor (Family Doctor)']
            };
            
            if (doctors[department]) {
                doctors[department].forEach(doctor => {
                    const option = document.createElement('option');
                    option.value = doctor;
                    option.textContent = doctor;
                    doctorSelect.appendChild(option);
                });
            }
        }
    });
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        if (!currentUser) {
            showNotification('Please login first', 'error');
            showLoginModal();
            return;
        }
        
        const appointmentData = {
            patientName: document.getElementById('patient-name').value,
            patientEmail: document.getElementById('patient-email').value,
            patientPhone: document.getElementById('patient-phone').value,
            department: document.getElementById('appointment-department').value,
            doctor: document.getElementById('appointment-doctor').value,
            appointmentDate: document.getElementById('appointment-date').value,
            timeSlot: document.getElementById('appointment-time').value,
            symptoms: document.getElementById('symptoms').value
        };
        
        // Mock API call
        showNotification('Appointment booked successfully!', 'success');
        hideModal('appointmentModal');
        
        // Update dashboard
        if (currentUser.appointments) {
            currentUser.appointments.push(appointmentData);
        } else {
            currentUser.appointments = [appointmentData];
        }
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        loadDashboardData();
    });
}

// ===== WEBRTC VIDEO CALL =====
async function startWebRTCCall() {
    try {
        // Show call interface
        showVideoCallInterface();
        
        // Get user media
        localStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: true
        });
        
        // Display local video
        const localVideo = document.getElementById('local-video');
        localVideo.srcObject = localStream;
        
        // Create peer connection
        peerConnection = new RTCPeerConnection(servers);
        
        // Add local stream to connection
        localStream.getTracks().forEach(track => {
            peerConnection.addTrack(track, localStream);
        });
        
        // Get remote stream
        peerConnection.ontrack = (event) => {
            const remoteVideo = document.getElementById('remote-video');
            remoteStream = event.streams[0];
            remoteVideo.srcObject = remoteStream;
        };
        
        // Create offer
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);
        
        // In a real app, you would send the offer to the other peer via signaling server
        // For demo, we'll simulate a connection
        simulateRemotePeer();
        
    } catch (error) {
        console.error('Error starting call:', error);
        showNotification('Error starting video call: ' + error.message, 'error');
    }
}

function simulateRemotePeer() {
    // In a real app, you would have signaling logic here
    setTimeout(() => {
        showNotification('Connecting to Dr. Anuj...', 'info');
    }, 1000);
}

function showVideoCallInterface() {
    // Remove old video overlay if exists
    const oldOverlay = document.getElementById('video-call-overlay');
    if (oldOverlay) oldOverlay.remove();
    
    // Create video call interface
    const videoCallHTML = `
        <div id="video-call-overlay" class="video-call-container">
            <div class="video-grid">
                <div class="video-wrapper">
                    <video id="local-video" autoplay muted></video>
                    <div class="video-label">You</div>
                </div>
                <div class="video-wrapper">
                    <video id="remote-video" autoplay></video>
                    <div class="video-label">Dr. Anuj</div>
                </div>
            </div>
            <div class="call-controls">
                <button class="call-btn call-btn-mute" id="mute-btn">
                    <i class="fas fa-microphone"></i>
                </button>
                <button class="call-btn call-btn-video" id="video-btn">
                    <i class="fas fa-video"></i>
                </button>
                <button class="call-btn call-btn-end" id="end-call-btn">
                    <i class="fas fa-phone-slash"></i>
                </button>
            </div>
        </div>
    `;
    
    document.body.insertAdjacentHTML('beforeend', videoCallHTML);
    
    // Add event listeners for call controls
    document.getElementById('mute-btn').addEventListener('click', toggleMute);
    document.getElementById('video-btn').addEventListener('click', toggleVideo);
    document.getElementById('end-call-btn').addEventListener('click', endCall);
}

function toggleMute() {
    if (localStream) {
        const audioTracks = localStream.getAudioTracks();
        audioTracks.forEach(track => {
            track.enabled = !track.enabled;
        });
        const btn = document.getElementById('mute-btn');
        btn.innerHTML = track.enabled ? '<i class="fas fa-microphone"></i>' : '<i class="fas fa-microphone-slash"></i>';
    }
}

function toggleVideo() {
    if (localStream) {
        const videoTracks = localStream.getVideoTracks();
        videoTracks.forEach(track => {
            track.enabled = !track.enabled;
        });
        const btn = document.getElementById('video-btn');
        btn.innerHTML = track.enabled ? '<i class="fas fa-video"></i>' : '<i class="fas fa-video-slash"></i>';
    }
}

function endCall() {
    // Close peer connection
    if (peerConnection) {
        peerConnection.close();
        peerConnection = null;
    }
    
    // Stop local stream
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }
    
    // Stop remote stream
    if (remoteStream) {
        remoteStream.getTracks().forEach(track => track.stop());
        remoteStream = null;
    }
    
    // Remove video interface
    const videoOverlay = document.getElementById('video-call-overlay');
    if (videoOverlay) videoOverlay.remove();
    
    // Generate prescription
    generatePrescription();
}

function generatePrescription() {
    const patientID = "MEDI-" + Math.floor(1000 + Math.random() * 9000);
    const record = {
        id: patientID,
        doctor: "Dr. Anuj",
        diagnosis: "Seasonal Viral Infection",
        medicines: [
            { name: "Paracetamol 500mg", dosage: "1 tablet", frequency: "Every 6 hours", duration: "3 days" },
            { name: "Amoxicillin 250mg", dosage: "1 capsule", frequency: "Twice daily", duration: "5 days" },
            { name: "Cough Syrup", dosage: "10ml", frequency: "Three times daily", duration: "5 days" }
        ],
        advice: "Get plenty of rest, drink warm fluids, and avoid cold foods.",
        date: new Date().toISOString().split('T')[0]
    };

    medicalDB[patientID] = record;
    localStorage.setItem('mediconnect_db', JSON.stringify(medicalDB));

    // Update ID View
    const idView = document.getElementById('id-card-display');
    idView.innerHTML = `
        <div style="text-align: center;">
            <i class="fa-solid fa-qrcode" style="font-size: 5rem; color: #4489f7;"></i>
            <h2 style="margin: 10px 0; color:#4489f7;">${patientID}</h2>
            <p><strong>Doctor:</strong> ${record.doctor}</p>
            <p><strong>Diagnosis:</strong> ${record.diagnosis}</p>
            <p><strong>Date:</strong> ${record.date}</p>
            <hr>
            <p><strong>Medications:</strong></p>
            <ul style="text-align: left;">
                ${record.medicines.map(med => `<li>${med.name} - ${med.dosage} (${med.frequency}) for ${med.duration}</li>`).join('')}
            </ul>
            <p><strong>Advice:</strong> ${record.advice}</p>
        </div>
    `;

    showNotification(`Consultation complete! Your Health ID: ${patientID}`, 'success');
    
    // Switch to Health ID view in chatbot
    document.querySelector('[data-view="id-card"]').click();
}

function handleCallCommand(phoneNumber) {
    // In a real app, you would initiate a WebRTC call or SIP call
    // For now, we'll show a notification and start video call
    showNotification(`Initiating call to ${phoneNumber}...`, 'info');
    
    // Start WebRTC call after 2 seconds
    setTimeout(() => {
        startWebRTCCall();
    }, 2000);
}

// ===== DEPARTMENT PAGES =====
function setupDepartmentNavigation() {
    const departmentCards = document.querySelectorAll('.card-container .card');
    
    departmentCards.forEach(card => {
        card.addEventListener('click', function() {
            const department = this.querySelector('span').textContent;
            navigateToDepartment(department);
        });
    });
}

function navigateToDepartment(department) {
    const departmentData = {
        'Cardiology': {
            description: 'Specialized care for heart and cardiovascular conditions',
            doctors: [
                { name: 'Dr. Rajesh Sharma', specialization: 'Interventional Cardiology', experience: '15 years', qualification: 'MD, DM Cardiology' },
                { name: 'Dr. Priya Patel', specialization: 'Electrophysiology', experience: '12 years', qualification: 'MD, DNB Cardiology' }
            ],
            services: [
                'ECG & Echocardiography',
                'Angiography & Angioplasty',
                'Holter Monitoring',
                'Stress Test',
                'Pacemaker Implantation'
            ],
            conditions: [
                'Coronary Artery Disease',
                'Heart Failure',
                'Arrhythmias',
                'Hypertension',
                'Valvular Heart Disease'
            ]
        },
        'Neurology': {
            description: 'Expert care for brain and nervous system disorders',
            doctors: [
                { name: 'Dr. Amit Verma', specialization: 'Stroke Specialist', experience: '18 years', qualification: 'DM Neurology' },
                { name: 'Dr. Neha Singh', specialization: 'Epilepsy Specialist', experience: '10 years', qualification: 'MD, DNB Neurology' }
            ],
            services: [
                'EEG & EMG',
                'Nerve Conduction Studies',
                'Sleep Studies',
                'Botulinum Toxin Therapy',
                'Neurological Rehabilitation'
            ],
            conditions: [
                'Migraine & Headaches',
                'Epilepsy',
                'Parkinson\'s Disease',
                'Multiple Sclerosis',
                'Neuropathy'
            ]
        },
        'Orthopedics': {
            description: 'Comprehensive bone and joint care',
            doctors: [
                { name: 'Dr. Anil Gupta', specialization: 'Joint Replacement', experience: '20 years', qualification: 'MS Orthopedics' },
                { name: 'Dr. Sunita Reddy', specialization: 'Sports Medicine', experience: '8 years', qualification: 'DNB Orthopedics' }
            ],
            services: [
                'Joint Replacement Surgery',
                'Arthroscopy',
                'Fracture Management',
                'Spinal Surgery',
                'Sports Injury Treatment'
            ],
            conditions: [
                'Arthritis',
                'Back & Neck Pain',
                'Sports Injuries',
                'Osteoporosis',
                'Fractures'
            ]
        },
        'Pediatrics': {
            description: 'Compassionate care for children from birth through adolescence',
            doctors: [
                { name: 'Dr. Ravi Nair', specialization: 'Neonatology', experience: '14 years', qualification: 'MD Pediatrics' },
                { name: 'Dr. Sneha Joshi', specialization: 'Pediatric Cardiology', experience: '9 years', qualification: 'DNB Pediatrics' }
            ],
            services: [
                'Well-baby Checkups',
                'Vaccinations',
                'Growth & Development Monitoring',
                'Pediatric Emergency Care',
                'Adolescent Medicine'
            ],
            conditions: [
                'Childhood Infections',
                'Asthma & Allergies',
                'Developmental Disorders',
                'Nutritional Deficiencies',
                'Genetic Disorders'
            ]
        }
    };
    
    const data = departmentData[department] || {
        description: 'Specialized medical care',
        doctors: [{ name: 'Dr. Specialist', specialization: 'Expert', experience: '10+ years', qualification: 'MD' }],
        services: ['Consultation', 'Diagnosis', 'Treatment'],
        conditions: ['Various conditions']
    };
    
    const deptSection = document.querySelector('.online');
    deptSection.innerHTML = `
        <div class="department-page">
            <div class="department-header">
                <h2>${department} Department</h2>
                <p>${data.description}</p>
            </div>
            
            <div class="department-content">
                <div class="doctors-list">
                    <h3>Our ${department} Specialists</h3>
                    ${data.doctors.map(doc => `
                        <div class="doctor-card">
                            <h4>${doc.name}</h4>
                            <p><strong>Specialization:</strong> ${doc.specialization}</p>
                            <p><strong>Experience:</strong> ${doc.experience}</p>
                            <p><strong>Qualification:</strong> ${doc.qualification}</p>
                        </div>
                    `).join('')}
                </div>
                
                <div class="services-list">
                    <h3>Services Offered</h3>
                    <ul>
                        ${data.services.map(service => `<li>${service}</li>`).join('')}
                    </ul>
                </div>
                
                <div class="common-conditions">
                    <h3>Common Conditions Treated</h3>
                    <ul>
                        ${data.conditions.map(condition => `<li>${condition}</li>`).join('')}
                    </ul>
                </div>
                
                <button class="action-btn book-department-btn" onclick="showAppointmentModal('${department}')">
                    Book Appointment with ${department} Specialist
                </button>
            </div>
        </div>
    `;
    
    // Scroll to department section
    deptSection.scrollIntoView({ behavior: 'smooth' });
}

// ===== DASHBOARD & HEALTH RECORDS =====
async function loadDashboardData() {
    if (!currentUser) return;
    
    // Mock data - replace with actual API calls
    const mockAppointments = [
        { doctor: 'Dr. Rajesh Sharma', date: '2024-12-20', time: '10:00-11:00', status: 'Confirmed' },
        { doctor: 'Dr. Amit Verma', date: '2024-12-22', time: '14:00-15:00', status: 'Pending' }
    ];
    
    const mockHealthStats = {
        bloodPressure: '120/80',
        heartRate: '72',
        weight: '68',
        height: '175',
        lastVisit: '2024-11-15'
    };
    
    const mockMedications = [
        { name: 'Paracetamol', dosage: '500mg', frequency: 'As needed' },
        { name: 'Vitamin D3', dosage: '1000IU', frequency: 'Daily' }
    ];
    
    updateDashboardUI(mockAppointments, mockHealthStats, mockMedications);
}

function updateDashboardUI(appointments, healthStats, medications) {
    const dashboardContent = document.querySelector('.dashboard .contents');
    
    dashboardContent.innerHTML = `
        <div class="dashboard-grid">
            <div class="dashboard-card">
                <h4><i class="fas fa-calendar-check"></i> Upcoming Appointments</h4>
                ${appointments.map(apt => `
                    <div class="appointment-item">
                        <strong>${apt.doctor}</strong>
                        <div>${apt.date} at ${apt.time}</div>
                        <span class="status-badge ${apt.status.toLowerCase()}">${apt.status}</span>
                    </div>
                `).join('')}
                <button class="action-btn" style="margin-top: 15px;" onclick="showAppointmentModal()">Book New Appointment</button>
            </div>
            
            <div class="dashboard-card">
                <h4><i class="fas fa-heartbeat"></i> Health Summary</h4>
                <div class="health-stats">
                    <div class="stat-item">
                        <span class="stat-label">Blood Pressure</span>
                        <span class="stat-value">${healthStats.bloodPressure}</span>
                    </div>
                    <div class="stat-item">
                        <span class="stat-label">Heart Rate</span>
                        <span class="stat-value">${healthStats.heartRate}</span>
                    </div>
                    <div class="stat-item">
                        <span class="stat-label">Weight</span>
                        <span class="stat-value">${healthStats.weight} kg</span>
                    </div>
                </div>
            </div>
            
            <div class="dashboard-card">
                <h4><i class="fas fa-prescription-bottle-alt"></i> Current Medications</h4>
                ${medications.map(med => `
                    <div class="medication-item">
                        <strong>${med.name}</strong>
                        <div>${med.dosage} - ${med.frequency}</div>
                    </div>
                `).join('')}
            </div>
        </div>
    `;
}

async function loadHealthRecords() {
    if (!currentUser) {
        showNotification('Please login to view health records', 'error');
        showLoginModal();
        return;
    }
    
    // Mock health records - replace with API call
    const mockRecords = [
        {
            type: 'Prescription',
            title: 'Seasonal Flu Treatment',
            date: '2024-11-15',
            doctor: 'Dr. Rajesh Sharma',
            medications: [
                { name: 'Azithromycin', dosage: '500mg', frequency: 'Once daily', duration: '3 days' },
                { name: 'Paracetamol', dosage: '650mg', frequency: 'Every 6 hours', duration: '5 days' }
            ]
        },
        {
            type: 'Lab Report',
            title: 'Complete Blood Count',
            date: '2024-10-10',
            doctor: 'Dr. Lab Specialist',
            results: 'All parameters within normal range'
        },
        {
            type: 'Vaccination',
            title: 'Influenza Vaccine',
            date: '2024-09-01',
            doctor: 'Dr. Vaccination Center',
            notes: 'Annual flu shot administered'
        }
    ];
    
    displayHealthRecords(mockRecords);
}

function displayHealthRecords(records) {
    // Show in chatbot widget
    const chatView = document.getElementById('view-chat');
    const chatMessages = chatView.querySelector('.chat-messages');
    
    chatMessages.innerHTML = '';
    
    records.forEach(record => {
        const recordHTML = `
            <div class="card-glass">
                <div style="display: flex; justify-content: space-between; align-items: center;">
                    <strong>${record.type}</strong>
                    <span style="font-size: 0.8rem;">${record.date}</span>
                </div>
                <p><strong>${record.title}</strong></p>
                <p>Doctor: ${record.doctor}</p>
                ${record.medications ? `
                    <p><strong>Medications:</strong></p>
                    <ul>
                        ${record.medications.map(med => `
                            <li>${med.name} - ${med.dosage} (${med.frequency})</li>
                        `).join('')}
                    </ul>
                ` : ''}
                ${record.results ? `<p><strong>Results:</strong> ${record.results}</p>` : ''}
                ${record.notes ? `<p><strong>Notes:</strong> ${record.notes}</p>` : ''}
            </div>
        `;
        chatMessages.innerHTML += recordHTML;
    });
    
    // Switch to chat view
    document.querySelector('[data-view="chat"]').click();
}

// ===== UTILITY FUNCTIONS =====
function showModal(modalId) {
    document.getElementById(modalId).style.display = 'block';
}

function hideModal(modalId) {
    document.getElementById(modalId).style.display = 'none';
}

function showLoginModal() {
    showModal('loginModal');
}

function showAppointmentModal(department = '') {
    if (!currentUser) {
        showNotification('waiting for doctor recommend', 'error');
        showLoginModal();
        return;
    }
    
    const modal = document.getElementById('appointmentModal');
    if (department) {
        const deptSelect = modal.querySelector('#appointment-department');
        deptSelect.value = department;
        deptSelect.dispatchEvent(new Event('change'));
    }
    showModal('appointmentModal');
}

function showNotification(message, type = 'info') {
    // Remove existing notification
    const existingNotification = document.querySelector('.notification');
    if (existingNotification) existingNotification.remove();
    
    const notification = document.createElement('div');
    notification.className = `notification ${type}`;
    notification.textContent = message;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 25px;
        border-radius: 8px;
        color: white;
        background: ${type === 'success' ? '#10b981' : type === 'error' ? '#ef4444' : '#4489f7'};
        z-index: 10000;
        animation: slideInRight 0.3s;
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        notification.style.animation = 'slideOutRight 0.3s';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

function updateUIForLoggedInUser() {
    const authButton = document.getElementById('auth-button');
    if (authButton) {
        authButton.innerHTML = `<i class="fa-solid fa-sign-out-alt"></i> Logout`;
    }
    
    // Update user profile in nav
    const profileLink = document.querySelector('.nav-link a[href="#"]');
    if (profileLink && profileLink.textContent.includes('User Profile')) {
        profileLink.innerHTML = `<i class="fa-solid fa-user"></i> ${currentUser.name}`;
    }
}

function logoutUser() {
    localStorage.removeItem('currentUser');
    localStorage.removeItem('authToken');
    currentUser = null;
    authToken = null;
    
    updateUIForLoggedInUser();
    showNotification('Logged out successfully', 'info');
    location.reload();
}

function setupMainButtonListeners() {
    // Appointment-Patient button
    document.querySelector('a[href*="health1.html"]').addEventListener('click', (e) => {
        e.preventDefault();
        showAppointmentModal();
    });
    
    // View Dashboard button
    document.querySelector('a.btn:nth-child(2)').addEventListener('click', (e) => {
        e.preventDefault();
        if (!currentUser) {
            showNotification('Please login to view dashboard', 'error');
            showLoginModal();
        } else {
            loadDashboardData();
            document.querySelector('.dashboard').scrollIntoView({ behavior: 'smooth' });
        }
    });
    
    // Book Health Check button
    document.querySelector('a.btn:nth-child(3)').addEventListener('click', (e) => {
        e.preventDefault();
        showNotification('Health Check packages coming soon!', 'info');
    });
    
    // Get Expert Opinion button
    document.querySelector('a.btn:nth-child(4)').addEventListener('click', (e) => {
        e.preventDefault();
        startWebRTCCall();
    });
    
    // Service links
    document.querySelectorAll('.service-link').forEach(link => {
        link.addEventListener('click', (e) => {
            e.preventDefault();
            const service = link.closest('.service-card').querySelector('h3').textContent;
            
            switch(service) {
                case 'AI Medical Assistant':
                    document.getElementById('medi-widget').classList.remove('hidden');
                    document.querySelector('[data-view="chat"]').click();
                    break;
                case 'Video Consultation':
                    startWebRTCCall();
                    break;
                case 'Digital Pharmacy':
                    showNotification('Pharmacy portal coming soon!', 'info');
                    break;
                case 'Health Records':
                    if (!currentUser) {
                        showNotification('Please login to view health records', 'error');
                        showLoginModal();
                    } else {
                        loadHealthRecords();
                    }
                    break;
            }
        });
    });
}

// Add CSS for notification animation
const style = document.createElement('style');
style.textContent = `
    @keyframes slideInRight {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOutRight {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);

// Initialize on load
window.addEventListener('load', () => {
    // Close modals when clicking outside
    window.onclick = (event) => {
        if (event.target.classList.contains('modal')) {
            event.target.style.display = 'none';
        }
    };
    
    // Handle escape key
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            document.querySelectorAll('.modal').forEach(modal => {
                modal.style.display = 'none';
            });
        }
    });
});


