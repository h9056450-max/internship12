// Load saved buyers from browser storage
let buyers = JSON.parse(localStorage.getItem("buyers")) || [];

// Get HTML elements
const addLeadBtn = document.getElementById("addLeadBtn");
const leadsTable = document.getElementById("leadsTable");

// Add new buyer
addLeadBtn.addEventListener("click", function () {

    const name = prompt("Enter buyer name:");

    if (!name || !name.trim()) {
        return;
    }

    const company = prompt("Enter company name:");

    if (!company || !company.trim()) {
        return;
    }

    const email = prompt("Enter email address:");

    if (!email || !email.trim()) {
        return;
    }

    const country = prompt("Enter country:");

    if (!country || !country.trim()) {
        return;
    }

    const phone = prompt("Enter phone number (optional):") || "";

    // Basic email validation
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    const validEmail = emailPattern.test(email.trim());

    if (!validEmail) {
        alert("Invalid email address. Buyer not saved.");
        return;
    }

    // Create buyer object
    const buyer = {
        id: Date.now(),
        name: name.trim(),
        company: company.trim(),
        email: email.trim(),
        country: country.trim(),
        phone: phone.trim(),
        type: "Unclassified",
        valid: validEmail
    };

    // Prevent duplicate emails
    const duplicate = buyers.some(
        item => item.email.toLowerCase() === buyer.email.toLowerCase()
    );

    if (duplicate) {
        alert("This email address already exists!");
        return;
    }

    buyers.push(buyer);

    saveBuyers();
    displayBuyers();

    alert("Buyer added successfully!");

});


// Save buyers in local storage
function saveBuyers() {

    localStorage.setItem("buyers", JSON.stringify(buyers));

}


// Display buyers in table
function displayBuyers() {

    leadsTable.innerHTML = "";

    if (buyers.length === 0) {

        leadsTable.innerHTML = `
            <tr>
                <td colspan="6">No buyers added yet.</td>
            </tr>
        `;

        updateStatistics();
        return;
    }

    buyers.forEach(function (buyer) {

        const row = document.createElement("tr");

        const values = [
            buyer.name,
            buyer.company,
            buyer.email,
            buyer.country,
            buyer.phone || "-",
            buyer.type
        ];

        values.forEach(function (value) {

            const cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);

        });

        leadsTable.appendChild(row);

    });

    updateStatistics();

}


// Update dashboard statistics
function updateStatistics() {

    document.getElementById("totalBuyers").textContent =
        buyers.length;

    document.getElementById("validEmails").textContent =
        buyers.filter(buyer => buyer.valid).length;

    document.getElementById("businessBuyers").textContent =
        buyers.filter(buyer => buyer.type === "Business").length;

    loadEmailsSent();

}


// Count successfully sent emails from the backend
async function loadEmailsSent() {
    try {
        const response = await fetch("/api/gmail/history");
        const { history } = await response.json();
        document.getElementById("emailsSent").textContent =
            history.filter(item => item.status === "Sent").length;
    } catch (error) {
        console.error("Could not load email count:", error);
    }
}

// Display saved buyers when page loads
displayBuyers();
// CSV Import functionality

const importCsvBtn = document.getElementById("importCsvBtn");
const csvFile = document.getElementById("csvFile");

importCsvBtn.addEventListener("click", function () {
    csvFile.click();
});

csvFile.addEventListener("change", function (event) {

    const file = event.target.files[0];

    if (!file) return;

    const reader = new FileReader();

    reader.onload = function (e) {

        const lines = e.target.result
            .split(/\r?\n/)
            .filter(line => line.trim() !== "");

        const headers = lines[0].split(",").map(header =>
            header.trim().toLowerCase()
        );

        const required = ["name", "company", "email", "country"];

        if (!required.every(header => headers.includes(header))) {
            alert("CSV must contain: name, company, email, country");
            return;
        }

        let imported = 0;

        lines.slice(1).forEach(line => {

            const values = line.split(",");

            const record = {};

            headers.forEach((header, index) => {
                record[header] = (values[index] || "").trim();
            });

            if (!record.name || !record.email) return;

            const duplicate = buyers.some(buyer =>
                buyer.email.toLowerCase() === record.email.toLowerCase()
            );

            if (duplicate) return;

            const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
            if (!emailPattern.test(record.email)) return;

            buyers.push({
                id: Date.now() + imported,
                name: record.name,
                company: record.company || "",
                email: record.email,
                country: record.country || "",
                phone: record.phone || "",
                type: "Unclassified",
                valid: emailPattern.test(record.email)
            });

            imported++;

        });

        saveBuyers();
        displayBuyers();

        alert(imported + " buyers imported successfully!");

        csvFile.value = "";

    };

    reader.readAsText(file);

});
// Gemini AI Classification

const classifyBtn = document.getElementById("classifyBtn");

classifyBtn.addEventListener("click", async function () {

    if (buyers.length === 0) {
        alert("Please add buyers before classification.");
        return;
    }

    classifyBtn.disabled = true;
    classifyBtn.textContent = "Classifying...";

    try {

        const response = await fetch("/api/classify", {

            method: "POST",

            headers: {
                "Content-Type": "application/json"
            },

            body: JSON.stringify({
                buyers: buyers.map(buyer => ({
                    id: buyer.id,
                    name: buyer.name,
                    company: buyer.company,
                    email: buyer.email,
                    country: buyer.country
                }))
            })

        });

        const data = await response.json();

        if (!response.ok) {
            throw new Error(data.error || "Classification failed");
        }

        data.results.forEach(result => {

            const buyer = buyers.find(
                item => String(item.id) === String(result.id)
            );

            if (buyer && ["Business", "Individual"].includes(result.type)) {
                buyer.type = result.type;
                buyer.reason = result.reason || "";
            }

        });

        saveBuyers();
        displayBuyers();

        alert("AI classification completed successfully!");

    } catch (error) {

        console.error(error);

        alert("Classification failed: " + error.message);

    } finally {

        classifyBtn.disabled = false;
        classifyBtn.textContent = "Classify Leads";

    }

});