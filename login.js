// Hard-coded credentials
const VALID_EMAIL = "admin@gmail.com";
const VALID_PASSWORD = "1234";

document.getElementById("loginForm").addEventListener("submit", function(e) {
    e.preventDefault();

    const email = document.getElementById("email").value.trim();
    const password = document.getElementById("password").value.trim();
    const errorMsg = document.getElementById("errorMsg");

    if (email === VALID_EMAIL && password === VALID_PASSWORD) {
        // store session
        localStorage.setItem("travllLoggedIn", "true");

        // redirect to main page
        window.location.href = "index.html";
    } else {
        errorMsg.textContent = "Incorrect email or password";
    }
});
