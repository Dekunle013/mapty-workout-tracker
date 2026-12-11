"use strict";

import { Map as LeafletMap, TileLayer, Marker, Popup, LatLng } from "leaflet";

const form = document.querySelector(".form");
const containerWorkouts = document.querySelector(".workouts");
const inputType = document.querySelector(".form__input--type");
const inputDistance = document.querySelector(".form__input--distance");
const inputDuration = document.querySelector(".form__input--duration");
const inputCadence = document.querySelector(".form__input--cadence");
const inputElevation = document.querySelector(".form__input--elevation");
const btnDeleteAll = document.querySelector(".btn--delete-all");
const toast = document.querySelector(".toast");

class Workout {
  date = new Date();
  id = (Date.now() + "").slice(-10);
  clicks = 0;

  constructor(coords, duration, distance) {
    this.coords = coords; // [lat, log]
    this.duration = duration; // min
    this.distance = distance; // km
  }

  _setDescription() {
    // prettier-ignore
    const months = [
      "January",
      "February",
      "March",
      "April",
      "May",
      "June",
      "July",
      "August",
      "September",
      "October",
      "November",
      "December",
    ];

    this.description = `${this.type[0].toUpperCase()}${this.type.slice(1)} on ${months[this.date.getMonth()]} ${this.date.getDate()}`;
  }

  click() {
    this.clicks++;
  }
}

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

// const running = new Running([39, -12], 5.2, 24, 178);
// const cycling = new Cycling([39, -12], 27, 95, 523);
// console.log(running, cycling);

//--------------------------------------------------------
// Application Architecture
class App {
  #map;
  #mapZoomLevel = 13;
  #mapEvent;
  #workout = [];
  #markers = new Map(); // workout id → marker
  #deleteAllThreshold = 2;
  #editingId = null;

  constructor() {
    // Get user's position
    this._getPosition();

    // Get data from local storage
    this._getLocalStorage();

    // Attach event handlers
    form.addEventListener("submit", this._newWorkout.bind(this));
    inputType.addEventListener("change", this._toggleElevationField.bind(this));
    containerWorkouts.addEventListener("click", this._moveToPopup.bind(this));
    containerWorkouts.addEventListener("click", this._deleteWorkout.bind(this));
    btnDeleteAll.addEventListener("click", this._deleteAll.bind(this));
    containerWorkouts.addEventListener("click", this._editWorkout.bind(this));
  }

  _showMessage(text, type = "error") {
    toast.textContent = text;
    toast.className = `toast toast--${type}`;

    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => toast.classList.add("hidden"), 3000);
  }

  _getPosition() {
    if (navigator.geolocation)
      navigator.geolocation.getCurrentPosition(this._loadMap.bind(this), () => {
        () => this._showMessage("Could not get your location.");
      });
  }

  _loadMap(position) {
    const { latitude, longitude, accuracy } = position.coords;
    // console.log(`https://www.google.com/maps/@${latitude},${longitude}`);
    // console.log(`Accuracy: ${accuracy} meters`);

    const coords = [latitude, longitude];
    // console.log(this);

    this.#map = new LeafletMap("map").setView(coords, this.#mapZoomLevel);

    new TileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(this.#map);

    // new Marker(coords)
    //   .addTo(this.#map)
    //   .bindPopup("A pretty CSS popup.<br>Easily customizable.")
    //   .openPopup();

    // Handling clicks on map
    this.#map.on("click", this._showForm.bind(this));

    // Render workout markers from local storage
    this.#workout.forEach((work) => {
      this._renderWorkoutMarker(work);
    });

    this._fitAllWorkouts();
  }

  _showForm(mapE) {
    this.#mapEvent = mapE;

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

  _toggleElevationField() {
    inputElevation.closest(".form__row").classList.toggle("form__row--hidden");
    inputCadence.closest(".form__row").classList.toggle("form__row--hidden");
  }

  _newWorkout(e) {
    const validInputs = (...inputs) =>
      inputs.every((inp) => Number.isFinite(inp));

    const allPositive = (...inputs) => inputs.every((inp) => inp > 0);

    e.preventDefault();

    // Edit branch ----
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
        workout.calcPace();
      }

      if (workout.type === "cycling") {
        const elevation = +inputElevation.value;

        // Check if data is valid
        if (
          !validInputs(distance, duration, elevation) ||
          !allPositive(distance, duration)
        )
          return this._showMessage("Please enter positive numbers only.");

        workout.distance = distance;
        workout.duration = duration;
        workout.elevationGain = elevation;
        workout.calcSpeed();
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
      return;
    }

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
    console.log(workout);

    // Render workout on map as a marker
    this._renderWorkoutMarker(workout);

    // Render workout on list
    this._renderWorkout(workout);

    // Hide form + Clear input fields
    inputDistance.value =
      inputDuration.value =
      inputElevation.value =
      inputCadence.value =
        "";
    form.style.display = "none";
    form.classList.add("hidden");
    setTimeout(() => (form.style.display = "grid"), 1000);

    // Set local storage to all workouts
    this._setLocalStorage();

    this._toggleDeleteAll();

    this._showMessage("Workout added!", "success");
  }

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

    // Store the marker in the map with workout id as key
    this.#markers.set(workout.id, marker);

    // setTimeout(() => marker.remove(), 3000);
  }

  _renderWorkout(workout) {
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
    html += `</li>`;
    form.insertAdjacentHTML("afterend", html);
  }

  _moveToPopup(e) {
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

  _fitAllWorkouts() {
    if (!this.#workout.length) return;

    const coords = this.#workout.map((work) => work.coords);

    this.#map.fitBounds(coords, { padding: [50, 50], maxZoom: 15 });
  }

  _editWorkout(e) {
    const editBtn = e.target.closest(".workout__edit");
    if (!editBtn) return;

    const id = editBtn.closest(".workout").dataset.id;
    const workout = this.#workout.find((work) => work.id === id);

    this.#editingId = id;

    form.classList.remove("hidden");
    inputType.value = workout.type;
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

    inputType.disabled = true;
    inputDistance.focus();
  }

  _deleteWorkout(e) {
    const deleteBtn = e.target.closest(".workout__delete");
    if (!deleteBtn) return;
    if (!confirm("Confirm to delete this workout?")) return;

    const workoutEl = deleteBtn.closest(".workout");
    const id = workoutEl.dataset.id;

    // Remove the card
    workoutEl.remove();

    // Remove the pin
    this.#markers.get(id).remove();
    this.#markers.delete(id);

    // Remove from the array
    this.#workout = this.#workout.filter((work) => work.id !== id);

    // Save to local storage
    this._setLocalStorage();

    // Hide the delete all button if necessary
    this._toggleDeleteAll();

    this._showMessage("Workout Deleted!", "success");
  }

  _deleteAll() {
    if (!this.#workout.length) return;
    if (!confirm("Confirm to delete all workouts?")) return;

    // Remove every pin from the map
    this.#markers.forEach((marker) => marker.remove());
    this.#markers.clear();

    // Empty the array
    this.#workout = [];

    // Remove all cards from the list
    containerWorkouts.querySelectorAll(".workout").forEach((el) => el.remove());

    // Clear local storage
    localStorage.removeItem("workouts");

    // Hide the delete all button
    this._toggleDeleteAll();
  }

  _toggleDeleteAll() {
    if (this.#workout.length > this.#deleteAllThreshold) {
      btnDeleteAll.classList.remove("hidden");
    } else {
      btnDeleteAll.classList.add("hidden");
    }
  }

  _setLocalStorage() {
    localStorage.setItem("workouts", JSON.stringify(this.#workout));
  }

  _getLocalStorage() {
    const data = JSON.parse(localStorage.getItem("workouts"));
    // console.log(data);

    if (!data) return;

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

  reset() {
    localStorage.removeItem("workouts");
    location.reload();
  }
}

const app = new App();
