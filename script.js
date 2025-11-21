// ===== STATE MANAGEMENT =====
let state = {
    destinations: []
};

let map;
let markers = {};
let routeLine = null;
let searchTimeout;


// ===== INITIALIZATION =====
document.addEventListener('DOMContentLoaded', () => {
    initMap();
    loadFromLocalStorage();
    initEventListeners();
    renderDestinations();
    updateTripSummary();
});

// ===== MAP INITIALIZATION =====
function initMap() {
    map = L.map('map').setView([20, 0], 2);
    
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors',
        maxZoom: 19
    }).addTo(map);
}

// ===== LOCAL STORAGE =====
function saveToLocalStorage() {
    localStorage.setItem('travllData', JSON.stringify(state));
}

function loadFromLocalStorage() {
    const saved = localStorage.getItem('travllData');
    if (saved) {
        try {
            state = JSON.parse(saved);
            // Add markers for existing destinations
            state.destinations.forEach(dest => {
                addMarkerToMap(dest);
            });
            fitMapToBounds();
            drawRoute();
        } catch (e) {
            console.error('Failed to load saved data:', e);
            state = { destinations: [] };
        }
    }
}

function clearAllData() {
    if (confirm('Are you sure you want to clear all destinations? This cannot be undone.')) {
        state.destinations = [];
        saveToLocalStorage();
        
        // Clear all markers
        Object.values(markers).forEach(marker => map.removeLayer(marker));
        markers = {};
        
        renderDestinations();
        updateTripSummary();
        map.setView([20, 0], 2);
    }
}

// ===== EVENT LISTENERS =====
function initEventListeners() {
    // Navigation buttons
    document.getElementById('addDestinationBtn').addEventListener('click', openDestinationModal);
    document.getElementById('clearAllBtn').addEventListener('click', clearAllData);
    
    // Modal close buttons
    document.getElementById('closeModalBtn').addEventListener('click', closeDestinationModal);
    document.getElementById('closeActivityModalBtn').addEventListener('click', closeActivityModal);
    
    // Click outside modal to close
    document.getElementById('destinationModal').addEventListener('click', (e) => {
        if (e.target.id === 'destinationModal') closeDestinationModal();
    });
    document.getElementById('activityModal').addEventListener('click', (e) => {
        if (e.target.id === 'activityModal') closeActivityModal();
    });
    
    // ESC key to close modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            closeDestinationModal();
            closeActivityModal();
        }
    });
    
    // Forms
    document.getElementById('destinationForm').addEventListener('submit', handleAddDestination);
    document.getElementById('activityForm').addEventListener('submit', handleAddActivity);
    
    // Search input
    document.getElementById('placeSearch').addEventListener('input', handleSearch);
    
    // Date validation
    document.getElementById('startDate').addEventListener('change', handleStartDateChange);
}

// ===== MODAL MANAGEMENT =====
function openDestinationModal() {
    document.getElementById('destinationModal').classList.add('active');
    document.getElementById('destinationForm').reset();
    document.getElementById('searchResults').innerHTML = '';
    document.getElementById('selectedPlace').style.display = 'none';
    
    // Set minimum date to today
    const today = new Date().toISOString().split('T')[0];
    document.getElementById('startDate').min = today;
    document.getElementById('endDate').min = today;
    
    // Focus on search input
    setTimeout(() => {
        document.getElementById('placeSearch').focus();
    }, 100);
}

function closeDestinationModal() {
    document.getElementById('destinationModal').classList.remove('active');
}

function openActivityModal(destinationId) {
    const destination = state.destinations.find(d => d.id === destinationId);
    if (!destination) return;
    
    document.getElementById('activityDestinationId').value = destinationId;
    
    // Set date constraints based on destination dates
    const activityDateInput = document.getElementById('activityDate');
    activityDateInput.min = destination.startDate;
    activityDateInput.max = destination.endDate;
    
    document.getElementById('activityModal').classList.add('active');
    document.getElementById('activityForm').reset();
}

function closeActivityModal() {
    document.getElementById('activityModal').classList.remove('active');
}

// ===== SEARCH FUNCTIONALITY =====
function handleSearch(e) {
    const query = e.target.value.trim();
    const resultsContainer = document.getElementById('searchResults');
    
    // Clear previous timeout
    clearTimeout(searchTimeout);
    
    if (query.length < 3) {
        resultsContainer.innerHTML = '';
        return;
    }
    
    // Debounce search
    searchTimeout = setTimeout(() => {
        searchPlaces(query);
    }, 500);
}

async function searchPlaces(query) {
    const resultsContainer = document.getElementById('searchResults');
    resultsContainer.innerHTML = '<div class="loading-text"><div class="loading-spinner"></div> Searching...</div>';
    
    try {
        const response = await fetch(
            `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=5`,
            {
                headers: {
                    'User-Agent': 'Travll/1.0'
                }
            }
        );
        
        const results = await response.json();
        
        if (results.length === 0) {
            resultsContainer.innerHTML = '<div style="padding: 1rem; text-align: center; color: #718096;">No places found. Try a different search.</div>';
            return;
        }
        
        displaySearchResults(results);
    } catch (error) {
        console.error('Search failed:', error);
        resultsContainer.innerHTML = '<div style="padding: 1rem; text-align: center; color: #FF6B6B;">Search failed. Please check your connection.</div>';
    }
}

function displaySearchResults(results) {
    const resultsContainer = document.getElementById('searchResults');
    
    resultsContainer.innerHTML = results.map(result => `
        <div class="search-result-item" data-lat="${result.lat}" data-lon="${result.lon}" data-name="${escapeHtml(result.display_name)}">
            <strong>${escapeHtml(result.display_name.split(',')[0])}</strong>
            <span>${escapeHtml(result.display_name)}</span>
        </div>
    `).join('');
    
    // Add click listeners
    resultsContainer.querySelectorAll('.search-result-item').forEach(item => {
        item.addEventListener('click', selectPlace);
    });
}

function selectPlace(e) {
    const item = e.currentTarget;
    const lat = item.dataset.lat;
    const lon = item.dataset.lon;
    const name = item.dataset.name;
    
    // Fill hidden fields
    document.getElementById('latitude').value = lat;
    document.getElementById('longitude').value = lon;
    document.getElementById('placeName').value = name;
    
    // Show selected place
    document.getElementById('selectedPlaceName').textContent = name;
    document.getElementById('selectedPlace').style.display = 'flex';
    
    // Clear search
    document.getElementById('placeSearch').value = '';
    document.getElementById('searchResults').innerHTML = '';
    document.getElementById('placeSearch').required = false;
    document.getElementById('placeSearch').value = '';

}

// ===== DESTINATION MANAGEMENT =====
function handleAddDestination(e) {
    e.preventDefault();
    
    const name = document.getElementById('placeName').value;
    const lat = parseFloat(document.getElementById('latitude').value);
    const lon = parseFloat(document.getElementById('longitude').value);
    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;
    
    // Validate dates
    if (new Date(endDate) < new Date(startDate)) {
        alert('End date must be after start date');
        return;
    }
    
    const destination = {
        id: generateUUID(),
        name: name,
        coordinates: { lat, lng: lon },
        startDate: startDate,
        endDate: endDate,
        activities: []
    };
    
    state.destinations.push(destination);
    saveToLocalStorage();
    
    addMarkerToMap(destination);
    renderDestinations();
    updateTripSummary();
    fitMapToBounds();
    drawRoute(); 

    closeDestinationModal();
}

function deleteDestination(id) {
    if (confirm('Delete this destination and all its activities?')) {
        state.destinations = state.destinations.filter(d => d.id !== id);
        saveToLocalStorage();
        
        // Remove marker
        if (markers[id]) {
            map.removeLayer(markers[id]);
            delete markers[id];
        }
        
        renderDestinations();
        updateTripSummary();
        fitMapToBounds();
        drawRoute();   
    }
}

function focusOnDestination(id) {
    const destination = state.destinations.find(d => d.id === id);
    if (!destination) return;
    
    const { lat, lng } = destination.coordinates;
    map.flyTo([lat, lng], 10, {
        duration: 1.5
    });
    
    // Open popup
    if (markers[id]) {
        markers[id].openPopup();
    }
}

// ===== ACTIVITY MANAGEMENT =====
function handleAddActivity(e) {
    e.preventDefault();
    
    const destinationId = document.getElementById('activityDestinationId').value;
    const title = document.getElementById('activityTitle').value;
    const date = document.getElementById('activityDate').value;
    const time = document.getElementById('activityTime').value;
    
    const destination = state.destinations.find(d => d.id === destinationId);
    if (!destination) return;
    
    const activity = {
        id: generateUUID(),
        title: title,
        date: date,
        time: time
    };
    
    destination.activities.push(activity);
    saveToLocalStorage();
    
    renderDestinations();
    updateTripSummary();
    closeActivityModal();
}

function deleteActivity(destinationId, activityId) {
    const destination = state.destinations.find(d => d.id === destinationId);
    if (!destination) return;
    
    destination.activities = destination.activities.filter(a => a.id !== activityId);
    saveToLocalStorage();
    
    renderDestinations();
    updateTripSummary();
}

// ===== MAP OPERATIONS =====
function addMarkerToMap(destination) {
    const { lat, lng } = destination.coordinates;
    
    const marker = L.marker([lat, lng]).addTo(map);
    
    marker.bindPopup(`
        <div style="min-width: 150px;">
            <b>${escapeHtml(destination.name)}</b><br>
            <span style="color: #718096; font-size: 0.85rem;">
                ${formatDate(destination.startDate)} - ${formatDate(destination.endDate)}
            </span>
        </div>
    `);
    
    markers[destination.id] = marker;
}

function fitMapToBounds() {
    if (state.destinations.length === 0) {
        map.setView([20, 0], 2);
        return;
    }
    
    const bounds = L.latLngBounds(
        state.destinations.map(d => [d.coordinates.lat, d.coordinates.lng])
    );
    
    map.fitBounds(bounds, { padding: [50, 50] });
}

async function drawRoute() {
    const coords = state.destinations.map(d => `${d.coordinates.lng},${d.coordinates.lat}`);

    if (coords.length < 2) return;

    const url = `https://router.project-osrm.org/route/v1/driving/${coords.join(';')}?geometries=geojson`;

    const response = await fetch(url);
    const data = await response.json();

    const route = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);

    if (routeLine) map.removeLayer(routeLine);

    routeLine = L.polyline(route, {
        color: '#2EC4B6',
        weight: 4
    }).addTo(map);

    map.fitBounds(routeLine.getBounds(), { padding: [50, 50] });
}


// ===== RENDERING =====
function renderDestinations() {
    const container = document.getElementById('destinationsList');
    const emptyState = document.getElementById('emptyState');
    
    if (state.destinations.length === 0) {
        emptyState.style.display = 'block';
        return;
    }
    
    emptyState.style.display = 'none';
    
    // Sort by start date
    const sorted = [...state.destinations].sort((a, b) => 
        new Date(a.startDate) - new Date(b.startDate)
    );
    
    const html = sorted.map(dest => `
        <div class="destination-card" onclick="focusOnDestination('${dest.id}')">
            <div class="destination-header">
                <div>
                    <div class="destination-name">${escapeHtml(dest.name)}</div>
                    <div class="destination-dates">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <rect x="3" y="4" width="18" height="18" rx="2" ry="2"></rect>
                            <line x1="16" y1="2" x2="16" y2="6"></line>
                            <line x1="8" y1="2" x2="8" y2="6"></line>
                            <line x1="3" y1="10" x2="21" y2="10"></line>
                        </svg>
                        ${formatDate(dest.startDate)} - ${formatDate(dest.endDate)}
                    </div>
                </div>
                <div class="destination-actions">
                    <button class="icon-btn" onclick="event.stopPropagation(); openActivityModal('${dest.id}')" title="Add Activity">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <line x1="12" y1="5" x2="12" y2="19"></line>
                            <line x1="5" y1="12" x2="19" y2="12"></line>
                        </svg>
                    </button>
                    <button class="icon-btn delete" onclick="event.stopPropagation(); deleteDestination('${dest.id}')" title="Delete">
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            </div>
            
            ${dest.activities.length > 0 ? `
                <div class="activities-section">
                    <div class="activities-header">
                        <span class="activities-title">ACTIVITIES (${dest.activities.length})</span>
                    </div>
                    <div class="activities-list">
                        ${dest.activities.map(activity => `
                            <div class="activity-item">
                                <div class="activity-details">
                                    <div class="activity-title">${escapeHtml(activity.title)}</div>
                                    <div class="activity-time">${formatDate(activity.date)} at ${formatTime(activity.time)}</div>
                                </div>
                                <button class="activity-delete" onclick="event.stopPropagation(); deleteActivity('${dest.id}', '${activity.id}')" title="Delete">
                                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                        <line x1="18" y1="6" x2="6" y2="18"></line>
                                        <line x1="6" y1="6" x2="18" y2="18"></line>
                                    </svg>
                                </button>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : ''}
        </div>
    `).join('');
    
    container.innerHTML = html + emptyState.outerHTML;
}

function updateTripSummary() {
    const totalDestinations = state.destinations.length;
    const totalActivities = state.destinations.reduce((sum, dest) => sum + dest.activities.length, 0);
    
    document.getElementById('totalDestinations').textContent = totalDestinations;
    document.getElementById('totalActivities').textContent = totalActivities;
}

// ===== UTILITIES =====
function generateUUID() {
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
        const r = Math.random() * 16 | 0;
        const v = c === 'x' ? r : (r & 0x3 | 0x8);
        return v.toString(16);
    });
}

function formatDate(dateString) {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatTime(timeString) {
    const [hours, minutes] = timeString.split(':');
    const hour = parseInt(hours);
    const ampm = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour % 12 || 12;
    return `${displayHour}:${minutes} ${ampm}`;
}

function escapeHtml(text) {
    const map = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;'
    };
    return text.replace(/[&<>"']/g, m => map[m]);
}