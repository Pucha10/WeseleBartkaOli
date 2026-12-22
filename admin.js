document.addEventListener('DOMContentLoaded', async () => {
    // 1. Ochrona dostępu: sprawdzenie uprawnień administratora
    const savedUser = localStorage.getItem('wedding_guest');
    if (!savedUser) {
        window.location.href = 'index.html';
        return;
    }

    const user = JSON.parse(savedUser);
    if (!user.admin) {
        window.location.href = 'home.html';
        return;
    }

    // Elementy HTML
    const adminViewTitle = document.getElementById('admin-view-title');
    const statsView = document.getElementById('stats-view');
    const guestsListView = document.getElementById('guests-list-view');
    const guestsCardsContainer = document.getElementById('guests-cards-container');
    const exactDataBtn = document.getElementById('exact-data-btn');
    const adminSearchInput = document.getElementById('admin-search-input');
    const statFilled = document.getElementById('stat-filled');
    const statPending = document.getElementById('stat-pending');
    const statBoth = document.getElementById('stat-both');
    const statChurch = document.getElementById('stat-church');
    const statNone = document.getElementById('stat-none');
    const statAccPeople = document.getElementById('stat-acc-people');
    const statAccommodation = document.getElementById('stat-accommodation');
    const statConfirmedTotal = document.getElementById('stat-confirmed-total');

    const statsRows = document.querySelectorAll('.stats-row[data-category]');
    const categoryView = document.getElementById('category-view');
    const categorySummary = document.getElementById('category-summary');
    const categoryList = document.getElementById('category-list');
    const categoryBackBtn = document.getElementById('category-back-btn');

    // Kategorie statystyk: kto należy do danej listy (klik w wiersz statystyk)
    const categories = {
        filled: { title: 'Wypełnili formularz', match: g => !isPending(g) },
        pending: { title: 'Nie wypełnili formularza', match: isPending },
        both: { title: 'Ślub i wesele', match: g => g.churchPresent === true && g.weddingPresent === true },
        church: { title: 'Tylko ślub', match: g => g.churchPresent === true && g.weddingPresent === false },
        none: { title: 'Nie będzie', match: g => g.churchPresent === false && g.weddingPresent === false },
        accPeople: { title: 'Nocleg', match: g => g.needAccommodation === true, companion: true },
        rooms: { title: 'Potrzebne pokoje', match: g => g.needAccommodation === true && !!g.pin, companion: true, byFamily: true },
        wedding: { title: 'Osoby na weselu', match: g => g.weddingPresent === true, companion: true },
    };

    // Cache dla gości
    let cachedGuests = [];
    let currentView = 'stats'; // 'stats' | 'list' | 'category'

    // Pobranie danych na start
    await loadAndDisplayData();

    async function loadAndDisplayData() {
        cachedGuests = await getAllGuests();

        if (cachedGuests.length === 0) {
            if (statFilled) statFilled.textContent = "Błąd";
            return;
        }

        calculateAndSetStats(cachedGuests);
        statsRows.forEach(row => { row.disabled = false; });
    }

    function isPending(g) {
        return g.churchPresent === null && g.weddingPresent === null;
    }

    // Funkcja przeliczająca statystyki
    function calculateAndSetStats(guestsList) {
        let filledCount = 0;   
        let pendingCount = 0;  
        let bothCount = 0;     
        let churchOnlyCount = 0; 
        let noneCount = 0;     
        let confirmedGuests = 0;     
        let confirmedAdditional = 0; 
        let accPeopleCount = 0; 
        const accommodationFamilies = new Set();

        guestsList.forEach(g => {
            if (isPending(g)) {
                pendingCount++;
            } else {
                filledCount++;

                if (g.churchPresent === true && g.weddingPresent === true) {
                    bothCount++;
                } else if (g.churchPresent === true && g.weddingPresent === false) {
                    churchOnlyCount++;
                } else if (g.churchPresent === false && g.weddingPresent === false) {
                    noneCount++;
                }
            }

            if (g.weddingPresent === true) {
                confirmedGuests++;
                // Osoba towarzysząca liczy się tylko, gdy gość będzie na weselu
                if (g.additionalPersonPresent === true) {
                    confirmedAdditional++;
                }
            }

            if (g.needAccommodation === true) {
                accPeopleCount++;
                if (g.additionalPersonPresent === true) {
                    accPeopleCount++;
                }
                if (g.pin) {
                    accommodationFamilies.add(g.pin);
                }
            }
        });

        const totalConfirmedOnWedding = confirmedGuests + confirmedAdditional;
        const totalRoomsNeeded = accommodationFamilies.size;

        if (statFilled) statFilled.textContent = filledCount;
        if (statPending) statPending.textContent = pendingCount;
        if (statBoth) statBoth.textContent = bothCount;
        if (statChurch) statChurch.textContent = churchOnlyCount;
        if (statNone) statNone.textContent = noneCount;
        if (statAccPeople) statAccPeople.textContent = accPeopleCount;
        if (statAccommodation) statAccommodation.textContent = totalRoomsNeeded;
        if (statConfirmedTotal) statConfirmedTotal.textContent = totalConfirmedOnWedding;
    }

    // Inteligentny algorytm grupowania gości po PIN (gospodarstwach) i sortowania ich alfabetycznie
    function groupAndSortGuestsByFamily(guestsList) {
        const groups = {};

        // 1. Grupowanie gości po ich unikalnym PIN-ie
        guestsList.forEach(g => {
            const key = g.pin ? g.pin : `no-pin-${g.id}`;
            if (!groups[key]) {
                groups[key] = [];
            }
            groups[key].push(g);
        });

        // 2. Sortowanie wewnętrzne każdej rodziny alfabetycznie po nazwisku, by lider zaproszenia był na początku
        Object.keys(groups).forEach(key => {
            groups[key].sort((a, b) => a.surname.localeCompare(b.surname, 'pl'));
        });

        // 3. Sortowanie całych grup alfabetycznie na podstawie nazwiska reprezentanta grupy (pierwszej osoby)
        const sortedGroupsArray = Object.values(groups).sort((groupA, groupB) => {
            const repA = groupA[0];
            const repB = groupB[0];
            return repA.surname.localeCompare(repB.surname, 'pl');
        });

        // 4. Spłaszczenie tablicy z powrotem do jednej, ustrukturyzowanej listy gości
        const finalSortedGuests = [];
        sortedGroupsArray.forEach(group => {
            group.forEach(g => {
                finalSortedGuests.push(g);
            });
        });

        return finalSortedGuests;
    }

    function showView(view, title) {
        currentView = view;
        statsView.classList.toggle('hidden', view !== 'stats');
        guestsListView.classList.toggle('hidden', view !== 'list');
        categoryView.classList.toggle('hidden', view !== 'category');
        exactDataBtn.textContent = view === 'stats' ? "Dokładne dane" : "Pokaż statystyki";
        if (adminViewTitle) adminViewTitle.textContent = title;
    }

    function showStats() {
        calculateAndSetStats(cachedGuests);
        showView('stats', "Statystyki");
    }

    if (exactDataBtn) {
        exactDataBtn.addEventListener('click', () => {
            if (currentView === 'stats') {
                if (adminSearchInput) adminSearchInput.value = "";
                renderGuestsList(groupAndSortGuestsByFamily(cachedGuests));
                showView('list', "Lista gości");
            } else {
                showStats();
            }
        });
    }

    if (categoryBackBtn) categoryBackBtn.addEventListener('click', showStats);

    statsRows.forEach(row => {
        row.addEventListener('click', () => {
            const category = categories[row.dataset.category];
            renderCategory(category, row.querySelector('.stats-value').textContent);
            showView('category', category.title);
            adminViewTitle.scrollIntoView({ block: 'start' });
        });
    });

    function presenceLabel(g) {
        if (isPending(g)) return 'Brak odpowiedzi';
        if (g.churchPresent && g.weddingPresent) return 'Ślub i wesele';
        if (g.churchPresent) return 'Tylko ślub';
        if (g.weddingPresent) return 'Tylko wesele';
        return 'Nie będzie';
    }

    function addText(parent, tag, className, text) {
        const el = document.createElement(tag);
        el.className = className;
        el.textContent = text;
        parent.appendChild(el);
        return el;
    }

    // Lista osób z jednej kategorii, pogrupowana rodzinami (wspólny PIN)
    function renderCategory(category, count) {
        categoryList.innerHTML = "";
        categorySummary.textContent = category.byFamily
            ? `Razem: ${count} (jeden pokój na rodzinę)`
            : `Razem: ${count}`;

        const guests = groupAndSortGuestsByFamily(cachedGuests.filter(category.match));
        if (guests.length === 0) {
            addText(categoryList, 'p', 'category-empty', "Nikogo tu nie ma.");
            return;
        }

        let familyBox = null;
        let familyKey = null;
        guests.forEach(g => {
            const key = g.pin || `no-pin-${g.id}`;
            if (key !== familyKey) {
                familyKey = key;
                familyBox = document.createElement('div');
                familyBox.className = 'category-family';
                categoryList.appendChild(familyBox);
                addText(familyBox, 'span', 'category-pin', `PIN: ${g.pin || 'brak'}`);
            }

            const person = document.createElement('div');
            person.className = 'category-person';
            familyBox.appendChild(person);
            addText(person, 'span', 'category-name', `${g.name} ${g.surname}`);
            addText(person, 'span', 'category-status', presenceLabel(g));

            if (category.companion && g.additionalPersonPresent === true) {
                addText(familyBox, 'div', 'category-companion', "+ osoba towarzysząca");
            }
        });
    }

    if (adminSearchInput) {
        adminSearchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase().trim();
            
            if (query === "") {
                const processedGuests = groupAndSortGuestsByFamily(cachedGuests);
                renderGuestsList(processedGuests);
                return;
            }

            const directlyMatching = cachedGuests.filter(g => {
                const nameMatch = g.name && g.name.toLowerCase().includes(query);
                const surnameMatch = g.surname && g.surname.toLowerCase().includes(query);
                const pinMatch = g.pin && g.pin.includes(query);
                return nameMatch || surnameMatch || pinMatch;
            });

            const matchingPins = new Set();
            directlyMatching.forEach(g => {
                if (g.pin) {
                    matchingPins.add(g.pin);
                }
            });

            const filteredGuests = cachedGuests.filter(g => {
                const belongsToMatchingFamily = g.pin && matchingPins.has(g.pin);
                const matchedDirectlyWithoutPin = !g.pin && directlyMatching.some(dm => dm.id === g.id);
                
                return belongsToMatchingFamily || matchedDirectlyWithoutPin;
            });

            const processedGuests = groupAndSortGuestsByFamily(filteredGuests);
            renderGuestsList(processedGuests);
        });
    }
    function renderGuestsList(guestsList) {
        if (!guestsCardsContainer) return;
        guestsCardsContainer.innerHTML = "";

        guestsList.forEach(g => {
            const card = document.createElement('div');
            card.className = 'guest-admin-card';
            card.dataset.id = g.id;

            card.innerHTML = `
                <div class="guest-admin-name">
                    ${g.name} ${g.surname}
                    <!-- Wizualny znacznik wspólnego kodu PIN -->
                    <span class="guest-admin-pin-badge">PIN: ${g.pin || 'brak'}</span>
                </div>
                <div class="guest-admin-options">
                    <label class="admin-check-label">
                        <input type="checkbox" class="admin-check-church" ${g.churchPresent ? 'checked' : ''}>
                        <span class="admin-custom-check"></span>
                        <span class="admin-label-text">Ślub</span>
                    </label>
                    <label class="admin-check-label">
                        <input type="checkbox" class="admin-check-wedding" ${g.weddingPresent ? 'checked' : ''}>
                        <span class="admin-custom-check"></span>
                        <span class="admin-label-text">Wesele</span>
                    </label>
                    <label class="admin-check-label">
                        <input type="checkbox" class="admin-check-none" ${categories.none.match(g) ? 'checked' : ''}>
                        <span class="admin-custom-check"></span>
                        <span class="admin-label-text">Nie będzie</span>
                    </label>
                    <label class="admin-check-label">
                        <input type="checkbox" class="admin-check-accommodation" ${g.needAccommodation ? 'checked' : ''}>
                        <span class="admin-custom-check"></span>
                        <span class="admin-label-text">Nocleg</span>
                    </label>
                    
                    ${g.additionalPerson ? `
                    <label class="admin-check-label">
                        <input type="checkbox" class="admin-check-additional" ${g.additionalPersonPresent ? 'checked' : ''}>
                        <span class="admin-custom-check"></span>
                        <span class="admin-label-text">Osob. tow.</span>
                    </label>
                    ` : ''}
                </div>
                <div class="guest-admin-actions">
                    <button class="admin-save-guest-btn">Zapisz</button>
                    <span class="save-status"></span>
                </div>
            `;

            // "Nie będzie" wyklucza pozostałe opcje i odwrotnie
            const noneCheck = card.querySelector('.admin-check-none');
            const otherChecks = card.querySelectorAll('.guest-admin-options input:not(.admin-check-none)');
            noneCheck.addEventListener('change', () => {
                if (noneCheck.checked) otherChecks.forEach(check => { check.checked = false; });
            });
            otherChecks.forEach(check => {
                check.addEventListener('change', () => {
                    if (check.checked) noneCheck.checked = false;
                });
            });

            const saveBtn = card.querySelector('.admin-save-guest-btn');
            saveBtn.addEventListener('click', async () => {
                const id = g.id;
                const churchChecked = card.querySelector('.admin-check-church').checked;
                const weddingChecked = card.querySelector('.admin-check-wedding').checked;
                // Nic nie zaznaczone = brak odpowiedzi (null), a nie "Nie będzie"
                const answered = churchChecked || weddingChecked || noneCheck.checked;
                const churchPresent = answered ? churchChecked : null;
                const weddingPresent = answered ? weddingChecked : null;
                const needAccommodation = card.querySelector('.admin-check-accommodation').checked;
                
                const addCheck = card.querySelector('.admin-check-additional');
                const additionalPersonPresent = addCheck ? addCheck.checked : null;

                saveBtn.disabled = true;
                saveBtn.textContent = "Zapisywanie...";
                const statusSpan = card.querySelector('.save-status');
                statusSpan.textContent = "";

                const success = await updateSingleGuestRSVP(id, churchPresent, weddingPresent, additionalPersonPresent, needAccommodation);

                if (success) {
                    saveBtn.textContent = "Zapisano";
                    saveBtn.style.backgroundColor = "var(--sage-green)"; 
                    saveBtn.style.borderColor = "var(--sage-green)";
                    statusSpan.textContent = "✓";
                    statusSpan.style.color = "green";

                    const cachedGuest = cachedGuests.find(item => item.id == id);
                    if (cachedGuest) {
                        cachedGuest.churchPresent = churchPresent;
                        cachedGuest.weddingPresent = weddingPresent;
                        cachedGuest.needAccommodation = needAccommodation;
                        if (additionalPersonPresent !== null) {
                            cachedGuest.additionalPersonPresent = additionalPersonPresent;
                        }
                    }

                    setTimeout(() => {
                        saveBtn.disabled = false;
                        saveBtn.textContent = "Zapisz";
                        saveBtn.style.backgroundColor = "var(--accent-blue)";
                        saveBtn.style.borderColor = "#121212";
                        statusSpan.textContent = "";
                    }, 1500);
                } else {
                    saveBtn.disabled = false;
                    saveBtn.textContent = "Zapisz";
                    statusSpan.textContent = "Błąd";
                    statusSpan.style.color = "red";
                }
            });

            guestsCardsContainer.appendChild(card);
        });
    }
});