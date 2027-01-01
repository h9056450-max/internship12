const API = "";

// HTML elements
const connectGmailBtn =
    document.getElementById("connectGmailBtn");

const buyerSelect =
    document.getElementById("buyerSelect");

const recipientEmail =
    document.getElementById("recipientEmail");

const sendEmailBtn =
    document.getElementById("sendEmailBtn");

const emailStatus =
    document.getElementById("emailStatus");


// 1. Gmail Connection
connectGmailBtn.addEventListener("click", function () {
    window.location.href = `${API}/auth/google`;
});


// 2. Check Gmail Connection
async function checkGmailConnection() {
    try {
        const response = await fetch(
            `${API}/api/gmail/status`,
            { credentials: "include" }
        );

        const data = await response.json();

        if (data.connected) {
            connectGmailBtn.textContent = "Gmail Connected";
        }

    } catch (error) {
        console.error("Gmail status error:", error);
    }
}


// 3. Load Buyers
function loadBuyers() {

    const buyers = JSON.parse(
        localStorage.getItem("buyers") || "[]"
    );

    buyerSelect.innerHTML =
        '<option value="">Select a buyer</option>';

    buyers.filter(buyer => buyer.email).forEach(buyer => {

        const option = document.createElement("option");

        option.value = buyer.id;

        option.textContent =
            buyer.name + " - " + buyer.company;

        buyerSelect.appendChild(option);

    });

    console.log("Buyers loaded:", buyers.length);
}


// 4. Automatically fill buyer email
buyerSelect.addEventListener("change", function () {

    const buyers = JSON.parse(
        localStorage.getItem("buyers") || "[]"
    );

    const buyer = buyers.find(
        item => String(item.id) === buyerSelect.value
    );

    recipientEmail.value = buyer ? buyer.email : "";

});


// 5. Send Email
sendEmailBtn.addEventListener("click", async function () {

    const to = recipientEmail.value.trim();

    const subject =
        document.getElementById("emailSubject").value.trim();

    const message =
        document.getElementById("emailMessage").value.trim();

    if (!to || !subject || !message) {
        emailStatus.textContent =
            "Please fill all email fields.";
        return;
    }

    // Warn before emailing the same person again
    try {
        const { history } = await (await fetch(`${API}/api/gmail/history`)).json();
        const already = history.some(item =>
            item.status === "Sent" && item.to.toLowerCase() === to.toLowerCase());
        if (already && !confirm("You already emailed this address. Send again?")) return;
    } catch (error) {
        console.error(error);
    }

    sendEmailBtn.disabled = true;
    sendEmailBtn.textContent = "Sending...";

    try {

        const response = await fetch(
            `${API}/api/gmail/send`,
            {
                method: "POST",
                credentials: "include",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    to,
                    subject,
                    message
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Email sending failed");
        }

        emailStatus.textContent =
            "Email sent successfully!";

    } catch (error) {

        console.error(error);

        emailStatus.textContent =
            "Error: " + error.message;

    } finally {

        sendEmailBtn.disabled = false;
        sendEmailBtn.textContent = "Send Email";

    }

});


// 6. Initialize
loadBuyers();
checkGmailConnection();