const table = document.getElementById("historyTable");
const statusText = document.getElementById("historyStatus");

async function loadHistory() {
    try {
        const response = await fetch("http://localhost:5000/api/gmail/history");
        const { history } = await response.json();

        history.forEach(item => {
            const row = table.insertRow();
            [item.to, item.subject, item.status, new Date(item.date).toLocaleString()]
                .forEach(value => row.insertCell().textContent = value);
        });

        statusText.textContent = history.length ? "" : "No emails sent yet.";
    } catch (error) {
        statusText.textContent = "Could not load history. Is the backend running?";
    }
}

loadHistory();