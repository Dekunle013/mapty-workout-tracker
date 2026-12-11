"use strict";

import { Map as LeafletMap, TileLayer, Marker, Popup } from "leaflet";

/////////////////////////////////////////////////
// DOM ELEMENTS
/////////////////////////////////////////////////
const form = document.querySelector(".form");
const containerWorkouts = document.querySelector(".workouts");
const inputType = document.querySelector(".form__input--type");
const inputDistance = document.querySelector(".form__input--distance");
const inputDuration = document.querySelector(".form__input--duration");
const inputCadence = document.querySelector(".form__input--cadence");
const inputElevation = document.querySelector(".form__input--elevation");
const btnDeleteAll = document.querySelector(".btn--delete-all");
const toast = document.querySelector(".toast"); // message banner (errors / success)

/////////////////////////////////////////////////
// DATA CLASSES
/////////////////////////////////////////////////

// Parent class: everything shared by every workout
class Workout {
  date = new Date();
  id = (Date.now() + "").slice(-10); // last 10 digits of the timestamp, used as a unique id
  clicks = 0;

  constructor(coords, duration, distance) {
    this.coords = coords; // [lat, lng]
    this.duration = duration; // min
    this.distance = distance; // km
  }

  // Builds text like "Running on March 5"
  _setDescription() {
    // prettier-ignore
    const months = [
      "January", "February", "March", "April", "May", "June",
      "July", "August", "September", "October", "November", "December",
    ];

    this.description = `${this.type[0].toUpperCase()}${this.type.slice(1)} on ${months[this.date.getMonth()]} ${this.date.getDate()}`;
  }

  // Counts how many times the card was clicked
  click() {
    this.clicks++;
  }
}

// Child class: running adds cadence and pace
class Running extends Workout {
  type = "running";

  constructor(coords, duration, distance, cadence) {
    super(coords, duration, distance);
    this.cadence = cadence;
    this.calcPace();
    this._setDescription();
  }

  calcPace() {
    // min/km
    this.pace = this.duration / this.distance;
    return this.pace;
  }
}

// Child class: cycling adds elevation gain and speed
class Cycling extends Workout {
  type = "cycling";

  constructor(coords, duration, distance, elevationGain) {
    super(coords, duration, distance);
    this.elevationGain = elevationGain;
    this.calcSpeed();
    this._setDescription();
  }

  calcSpeed() {
    // km/h
    this.speed = this.distance / (this.duration / 60);
    return this.speed;
  }
}

// Quick manual tests (kept for reference)
// const running = new Running([39, -12], 24, 5.2, 178);
// const cycling = new Cycling([39, -12], 95, 27, 523);
// console.log(running, cycling);

//--------------------------------------------------------
// APPLICATION ARCHITECTURE
//--------------------------------------------------------
class App {
  // Private fields
  #map;
  #mapZoomLevel = 13;
  #mapEvent; // the last map click (gives us the coordinates)
  #workout = []; // array of all workouts
  #markers = new Map(); // workout id → map marker (needed to delete a pin)
  #deleteAllThreshold = 2; // "Delete all" shows when workouts exceed this number
  #editingId = null; // id of the workout being edited, or null when adding

  constructor() {
    // Get user's position (loads the map)
    this._getPosition();

    // Get data from local storage
    this._getLocalStorage();

    // Attach event handlers (bind keeps `this` pointing to the App)
    form.addEventListener("submit", this._newWorkout.bind(this));
    inputType.addEventListener("change", this._toggleElevationField.bind(this));
    // Three listeners on the same list (event delegation: each one checks what was clicked)
    containerWorkouts.addEventListener("click", this._moveToPopup.bind(this));
    containerWorkouts.addEventListener("click", this._deleteWorkout.bind(this));
    containerWorkouts.addEventListener("click", this._editWorkout.bind(this));
    btnDeleteAll.addEventListener("click", this._deleteAll.bind(this));
  }

  // ---------- UI helpers ----------

  // Shows the toast banner; type is "error" (red) or "success" (green)
  _showMessage(text, type = "error") {
    toast.textContent = text;
    toast.className = `toast toast--${type}`; // replacing classes also removes "hidden"

    clearTimeout(this._toastTimer); // stop an older timer from hiding a newer message
    this._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
  }

  // ---------- Map ----------

  _getPosition() {
    if (navigator.geolocation)
      navigator.geolocation.getCurrentPosition(
        this._loadMap.bind(this),
        // FIX: the old version wrapped the call in a second arrow function that never ran,
        // so the error message was never shown
        () => this._showMessage("Could not get your location."),
      );
  }

  _loadMap(position) {
    // `accuracy` was destructured but never used
    // const { latitude, longitude, accuracy } = position.coords;
    const { latitude, longitude } = position.coords;
    // console.log(`https://www.google.com/maps/@${latitude},${longitude}`);

    const coords = [latitude, longitude];

    this.#map = new LeafletMap("map").setView(coords, this.#mapZoomLevel);

    new TileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.#map);

    // Demo marker from the tutorial, replaced by the workout markers
    // new Marker(coords)
    //   .addTo(this.#map)
    //   .bindPopup("A pretty CSS popup.<br>Easily customizable.")
    //   .openPopup();

    // Handling clicks on map
    this.#map.on("click", this._showForm.bind(this));

    // Render workout markers from local storage
    // (markers need the map, so they are drawn here, not in _getLocalStorage)
    this.#workout.forEach((work) => {
      this._renderWorkoutMarker(work);
    });

    // Zoom the map so all saved workouts are visible
    this._fitAllWorkouts();
  }

  // Zooms and pans the map so every workout pin is visible
  _fitAllWorkouts() {
    if (!this.#workout.length) return; // nothing to fit

    const coords = this.#workout.map((work) => work.coords);

    // padding keeps pins off the edge; maxZoom stops a single pin from zooming in too far
    this.#map.fitBounds(coords, { padding: [50, 50], maxZoom: 15 });
  }

  // ---------- Form ----------

  // Runs when the map is clicked
  _showForm(mapE) {
    this.#mapEvent = mapE;

    // A map click means "add a new workout", so leave edit mode and clear the old values
    if (this.#editingId) {
      this.#editingId = null;
      inputType.disabled = false;
      inputDistance.value =
        inputDuration.value =
        inputElevation.value =
        inputCadence.value =
          "";
    }

    form.classList.remove("hidden");
    inputDistance.focus();
  }

  // Swaps the cadence / elevation row when the type dropdown changes
  _toggleElevationField() {
    inputElevation.closest(".form__row").classList.toggle("form__row--hidden");
    inputCadence.closest(".form__row").classList.toggle("form__row--hidden");
  }

  // Runs on form submit: edits an existing workout OR adds a new one
  _newWorkout(e) {
    // Validation helpers
    const validInputs = (...inputs) =>
      inputs.every((inp) => Number.isFinite(inp));

    const allPositive = (...inputs) => inputs.every((inp) => inp > 0);

    e.preventDefault();

    // ===== EDIT BRANCH =====
    if (this.#editingId) {
      const workout = this.#workout.find((work) => work.id === this.#editingId);

      const distance = +inputDistance.value;
      const duration = +inputDuration.value;

      if (workout.type === "running") {
        const cadence = +inputCadence.value;

        if (
          !validInputs(distance, duration, cadence) ||
          !allPositive(distance, duration, cadence)
        )
          return this._showMessage("Please enter positive numbers only.");

        workout.distance = distance;
        workout.duration = duration;
        workout.cadence = cadence;
        workout.calcPace(); // recalculate, otherwise the card shows a stale pace
      }

      if (workout.type === "cycling") {
        const elevation = +inputElevation.value;

        // Elevation may be negative, so only distance and duration must be positive
        if (
          !validInputs(distance, duration, elevation) ||
          !allPositive(distance, duration)
        )
          return this._showMessage("Please enter positive numbers only.");

        workout.distance = distance;
        workout.duration = duration;
        workout.elevationGain = elevation;
        workout.calcSpeed(); // recalculate, otherwise the card shows a stale speed
      }

      // Replace the old card with a fresh one
      containerWorkouts
        .querySelector(`.workout[data-id="${workout.id}"]`)
        .remove();
      this._renderWorkout(workout);

      // Save, then reset the edit state and hide the form
      this._setLocalStorage();
      this.#editingId = null;
      inputType.disabled = false;
      inputDistance.value =
        inputDuration.value =
        inputElevation.value =
        inputCadence.value =
          "";
      form.classList.add("hidden");

      this._showMessage("Workout Updated!", "success");
      return; // stop here so the add-new code below does not run
    }

    // ===== ADD-NEW BRANCH =====

    // Get data from form
    const type = inputType.value;
    const distance = +inputDistance.value;
    const duration = +inputDuration.value;
    const { lat, lng } = this.#mapEvent.latlng;
    let workout;

    // Running activity? create running object
    if (type === "running") {
      const cadence = +inputCadence.value;

      // Check if data is valid
      if (
        !validInputs(distance, duration, cadence) ||
        !allPositive(distance, duration, cadence)
      )
        return this._showMessage("Please enter positive numbers only.");

      // Argument order must match the constructor: (coords, duration, distance, cadence)
      workout = new Running([lat, lng], duration, distance, cadence);
    }

    // Cycling activity? create cycling object
    if (type === "cycling") {
      const elevation = +inputElevation.value;

      // Check if data is valid
      if (
        !validInputs(distance, duration, elevation) ||
        !allPositive(distance, duration)
      )
        return this._showMessage("Please enter positive numbers only.");

      workout = new Cycling([lat, lng], duration, distance, elevation);
    }

    // Add new object to workout array
    this.#workout.push(workout);
    // console.log(workout);

    // Render workout on map as a marker
    this._renderWorkoutMarker(workout);

    // Render workout on list
    this._renderWorkout(workout);

    // Hide form + clear input fields
    inputDistance.value =
      inputDuration.value =
      inputElevation.value =
      inputCadence.value =
        "";
    form.style.display = "none"; // skip the slide-out animation
    form.classList.add("hidden");
    setTimeout(() => (form.style.display = "grid"), 1000); // restore so it can show again

    // Set local storage to all workouts
    this._setLocalStorage();

    // Show or hide the "Delete all" button
    this._toggleDeleteAll();

    this._showMessage("Workout added!", "success");
  }

  // ---------- Rendering ----------

  // Draws the pin on the map and remembers it by workout id
  _renderWorkoutMarker(workout) {
    const marker = new Marker(workout.coords)
      .addTo(this.#map)
      .bindPopup(
        new Popup({
          maxWidth: 250,
          minWidth: 100,
          autoClose: false,
          closeOnClick: false,
          className: `${workout.type}-popup`,
        }),
      )
      .setPopupContent(
        `${workout.type === "running" ? "🏃‍♂️" : "🚴‍♀️"} ${workout.description}`,
      )
      .openPopup();

    // Store the marker with the workout id as key, so delete can find it later
    this.#markers.set(workout.id, marker);

    // Test line used to prove marker.remove() works
    // setTimeout(() => marker.remove(), 3000);
  }

  // Builds the workout card and inserts it under the form
  _renderWorkout(workout) {
    // Shared part: both types have these
    let html = `
    <li class="workout workout--${workout.type}" data-id="${workout.id}">
          <h2 class="workout__title">${workout.description}</h2>
          <button class="workout__delete">❌</button>
          <button class="workout__edit" title="Edit workout">📝</button>
          <div class="workout__details">
            <span class="workout__icon">${workout.type === "running" ? "🏃‍♂️" : "🚴‍♀️"}</span>
            <span class="workout__value">${workout.distance}</span>
            <span class="workout__unit">km</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">⏱</span>
            <span class="workout__value">${workout.duration}</span>
            <span class="workout__unit">min</span>
          </div>
          `;

    // Running-only part
    if (workout.type === "running")
      html += `
          <div class="workout__details">
            <span class="workout__icon">⚡️</span>
            <span class="workout__value">${workout.pace.toFixed(1)}</span>
            <span class="workout__unit">min/km</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">🦶🏼</span>
            <span class="workout__value">${workout.cadence}</span>
            <span class="workout__unit">spm</span>
          </div>
            `;

    // Cycling-only part
    if (workout.type === "cycling")
      html += `
          <div class="workout__details">
            <span class="workout__icon">⚡️</span>
            <span class="workout__value">${workout.speed.toFixed(1)}</span>
            <span class="workout__unit">km/h</span>
          </div>
          <div class="workout__details">
            <span class="workout__icon">⛰</span>
            <span class="workout__value">${workout.elevationGain}</span>
            <span class="workout__unit">m</span>
          </div>
    `;

    html += `</li>`; // close the card once, for both types
    form.insertAdjacentHTML("afterend", html); // newest card goes on top
  }

  // ---------- Card actions (event delegation) ----------

  // Click a card → pan the map to its pin
  _moveToPopup(e) {
    // Ignore clicks on the ❌ / 📝 buttons
    if (e.target.closest(".workout__delete, .workout__edit")) return;

    const workoutEl = e.target.closest(".workout");

    if (!workoutEl) return;

    const workout = this.#workout.find(
      (work) => work.id === workoutEl.dataset.id,
    );

    this.#map.setView(workout.coords, this.#mapZoomLevel, {
      animate: true,
      pan: {
        duration: 1,
      },
    });

    workout.click();
  }

  // Click 📝 → fill the form with the workout's values and enter edit mode
  _editWorkout(e) {
    const editBtn = e.target.closest(".workout__edit");
    if (!editBtn) return;

    const id = editBtn.closest(".workout").dataset.id;
    const workout = this.#workout.find((work) => work.id === id);

    this.#editingId = id; // remember which workout is being edited

    form.classList.remove("hidden");
    inputType.value = workout.type;

    // Force the right row to show (changing .value by code does not fire "change")
    inputCadence
      .closest(".form__row")
      .classList.toggle("form__row--hidden", workout.type === "cycling");
    inputElevation
      .closest(".form__row")
      .classList.toggle("form__row--hidden", workout.type === "running");

    inputDistance.value = workout.distance;
    inputDuration.value = workout.duration;

    if (workout.type === "running") inputCadence.value = workout.cadence;
    if (workout.type === "cycling")
      inputElevation.value = workout.elevationGain;

    inputType.disabled = true; // type can't change (Running ↔ Cycling is a different class)
    inputDistance.focus();
  }

  // Click ❌ → remove card, pin, array entry and saved data
  _deleteWorkout(e) {
    const deleteBtn = e.target.closest(".workout__delete");
    if (!deleteBtn) return;
    if (!confirm("Confirm to delete this workout?")) return;

    const workoutEl = deleteBtn.closest(".workout");
    const id = workoutEl.dataset.id;

    // 1. Remove the card
    workoutEl.remove();

    // 2. Remove the pin
    this.#markers.get(id).remove();
    this.#markers.delete(id);

    // 3. Remove from the array
    this.#workout = this.#workout.filter((work) => work.id !== id);

    // 4. Save to local storage
    this._setLocalStorage();

    // Hide the delete all button if necessary
    this._toggleDeleteAll();

    this._showMessage("Workout Deleted!", "success");
  }

  // Click "Delete all" → same four steps, for every workout
  _deleteAll() {
    if (!this.#workout.length) return;
    if (!confirm("Confirm to delete all workouts?")) return;

    // Remove every pin from the map
    this.#markers.forEach((marker) => marker.remove());
    this.#markers.clear();

    // Empty the array
    this.#workout = [];

    // Remove all cards (not innerHTML = "", because the form lives inside this list)
    containerWorkouts.querySelectorAll(".workout").forEach((el) => el.remove());

    // Clear local storage
    localStorage.removeItem("workouts");

    // Hide the delete all button
    this._toggleDeleteAll();

    this._showMessage("All workouts deleted.", "success");
  }

  // Shows "Delete all" only when workouts exceed the threshold
  _toggleDeleteAll() {
    if (this.#workout.length > this.#deleteAllThreshold) {
      btnDeleteAll.classList.remove("hidden");
    } else {
      btnDeleteAll.classList.add("hidden");
    }
  }

  // ---------- Local storage ----------

  _setLocalStorage() {
    localStorage.setItem("workouts", JSON.stringify(this.#workout));
  }

  _getLocalStorage() {
    const data = JSON.parse(localStorage.getItem("workouts"));
    // console.log(data);

    if (!data) return; // first visit: nothing saved yet

    // JSON turns objects into plain objects and loses the prototype link,
    // so reconnect each one to Running or Cycling to get its methods back
    data.forEach((work) => {
      if (work.type === "running") {
        Object.setPrototypeOf(work, Running.prototype);
      }

      if (work.type === "cycling") {
        Object.setPrototypeOf(work, Cycling.prototype);
      }
    });

    this.#workout = data;

    this.#workout.forEach((work) => {
      this._renderWorkout(work);
    });

    this._toggleDeleteAll();
  }

  // Clears saved workouts and reloads. Call as app.reset().
  // Note: `app` is module-scoped, so to use it from the console, add: window.app = app;
  reset() {
    localStorage.removeItem("workouts");
    location.reload();
  }
}

const app = new App();
