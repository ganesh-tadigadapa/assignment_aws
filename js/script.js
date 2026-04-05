// ================= CONFIGURATION =================
const API_BASE_URL = 'http://assignment-alb-1205656547.us-east-1.elb.amazonaws.com';

// ================= REGISTER =================
async function register(event) {
    event.preventDefault();

    let name = document.getElementById("name").value;
    let email = document.getElementById("email").value;
    let password = document.getElementById("password").value;
    let role = document.getElementById("role").value;

    if (!name || !email || !password) {
        alert("Please fill all fields!");
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/register`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ name, email, password, role })
        });

        const data = await response.json();

        if (response.ok) {
            alert("Registered successfully!");
            window.location.href = "index.html";
        } else {
            alert(data.error || "Registration failed!");
        }
    } catch (error) {
        console.error('Registration error:', error);
        alert("Registration failed! Please check your connection.");
    }
}


// ================= LOGIN =================
async function login(event) {
    event.preventDefault();

    let email = document.getElementById("email").value;
    let password = document.getElementById("password").value;
    let role = document.getElementById("role").value;

    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ email, password, role })
        });

        const data = await response.json();

        if (response.ok) {
            localStorage.setItem("token", data.token);
            localStorage.setItem("currentUser", JSON.stringify(data.user));

            if (role === "student") {
                window.location.href = "dashboard.html";
            } else {
                window.location.href = "faculty.html";
            }
        } else {
            alert(data.error || "Login failed!");
        }
    } catch (error) {
        console.error('Login error:', error);
        alert("Login failed! Please check your connection.");
    }
}


// ================= AUTH CHECK =================
function checkAuth() {
    let token = localStorage.getItem("token");
    let user = localStorage.getItem("currentUser");

    if (!token || !user) {
        alert("Please login first!");
        window.location.href = "index.html";
    }
}


// ================= LOGOUT =================
function logout() {
    localStorage.removeItem("token");
    localStorage.removeItem("currentUser");
    window.location.href = "index.html";
}


// ================= NAVIGATION =================
function goToUpload() {
    window.location.href = "upload.html";
}

function goBack() {
    window.location.href = "dashboard.html";
}


// ================= UPLOAD FILE =================
async function uploadFile(event) {
    event.preventDefault();

    let subject = document.getElementById("subject").value;
    let fileInput = document.getElementById("file");

    if (!subject || fileInput.files.length === 0) {
        alert("Please fill all fields!");
        return;
    }

    let token = localStorage.getItem("token");

    if (!token) {
        alert("Session expired! Please login again.");
        window.location.href = "index.html";
        return;
    }

    try {
        const formData = new FormData();
        formData.append('subject', subject);
        formData.append('file', fileInput.files[0]);

        const response = await fetch(`${API_BASE_URL}/upload`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${token}`
            },
            body: formData
        });

        const data = await response.json();

        if (response.ok) {
            alert("Assignment uploaded successfully!");
            window.location.href = "dashboard.html";
        } else {
            alert(data.error || "Upload failed!");
        }
    } catch (error) {
        console.error('Upload error:', error);
        alert("Upload failed! Please check your connection.");
    }
}


// ================= USER INFO =================
function loadUserInfo() {
    let user = JSON.parse(localStorage.getItem("currentUser"));
    let info = document.getElementById("userInfo");

    if (user && info) {
        info.innerText = `${user.name} (${user.email})`;
    }
}


// ================= STUDENT DASHBOARD =================
async function loadDashboard() {
    checkAuth();

    let token = localStorage.getItem("token");
    let list = document.getElementById("submissionList");
    let emptyMsg = document.getElementById("emptyMsg");

    if (!list) return;

    list.innerHTML = "";

    try {
        const response = await fetch(`${API_BASE_URL}/student/submissions`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const submissions = await response.json();

            if (submissions.length === 0) {
                if (emptyMsg) emptyMsg.style.display = "block";
                return;
            }

            if (emptyMsg) emptyMsg.style.display = "none";

            submissions.forEach(s => {
                let li = document.createElement("li");
                li.className = "list-group-item d-flex justify-content-between align-items-center";

                const formattedTime = new Date(s.timestamp).toLocaleString();
                li.innerHTML = `
                    <div>
                        <strong>${s.subject}</strong><br>
                        <small>${s.file_name}</small>
                    </div>
                    <span class="badge bg-success">${formattedTime}</span>
                `;

                list.appendChild(li);
            });
        } else {
            alert('Failed to load submissions');
        }
    } catch (error) {
        console.error('Dashboard error:', error);
        alert('Failed to load submissions. Please check your connection.');
    }
}


// ================= FACULTY INFO =================
function loadFacultyInfo() {
    let user = JSON.parse(localStorage.getItem("currentUser"));
    let info = document.getElementById("facultyInfo");

    if (user && info) {
        info.innerText = `${user.name} (${user.email})`;
    }
}


// ================= FACULTY DASHBOARD =================
async function loadFaculty() {
    checkAuth();

    let token = localStorage.getItem("token");
    let list = document.getElementById("facultyList");
    let emptyMsg = document.getElementById("emptyFaculty");

    if (!list) return;

    list.innerHTML = "";

    try {
        const response = await fetch(`${API_BASE_URL}/faculty/submissions`, {
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });

        if (response.ok) {
            const submissions = await response.json();

            if (submissions.length === 0) {
                if (emptyMsg) emptyMsg.style.display = "block";
                return;
            }

            if (emptyMsg) emptyMsg.style.display = "none";

            submissions.forEach(s => {
                let li = document.createElement("li");
                li.className = "list-group-item d-flex justify-content-between align-items-center";

                const formattedTime = new Date(s.timestamp).toLocaleString();
                li.innerHTML = `
                    <div>
                        <strong>${s.student_name} (${s.student_email})</strong><br>
                        <small>${s.subject} - ${s.file_name}</small>
                    </div>
                    <span class="badge bg-primary">${formattedTime}</span>
                `;

                list.appendChild(li);
            });
        } else {
            alert('Failed to load submissions');
        }
    } catch (error) {
        console.error('Faculty dashboard error:', error);
        alert('Failed to load submissions. Please check your connection.');
    }
}