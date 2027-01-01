const discoverBtn = document.getElementById("discoverBtn");

discoverBtn.addEventListener("click", async function () {
    const city = document.getElementById("cityInput").value.trim();
    if (!city) return alert("Enter a city, for example: Houston, Texas");

    discoverBtn.disabled = true;
    discoverBtn.textContent = "Searching (up to 2 minutes)...";

    try {
        const response = await fetch("/api/discover", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ city })
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error);

        let added = 0;
        data.results.forEach(shop => {
            const duplicate = buyers.some(b =>
                (shop.email && b.email.toLowerCase() === shop.email) ||
                (b.company === shop.company && (b.phone || "") === shop.phone));
            if (duplicate) return;

            buyers.push({
                ...shop,
                id: Date.now() + added,
                name: shop.company,
                country: "United States",
                type: "Unclassified",
                valid: Boolean(shop.email)
            });
            added++;
        });

        saveBuyers();
        displayBuyers();
        alert(added + " new buyers added.");
    } catch (error) {
        alert("Search failed: " + error.message);
    } finally {
        discoverBtn.disabled = false;
        discoverBtn.textContent = "Find Buyers";
    }
});
