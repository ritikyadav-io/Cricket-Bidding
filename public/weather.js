(() => {
  document.addEventListener("click", (e) => {
    if (!e.target.closest("[data-weather]")) return;
    modal.innerHTML =
      '<div class="row"><h1>Match weather</h1><button id="weatherClose">Close</button></div><label>City or town<input type="search" id="city" maxlength="70" placeholder="Enter a city"></label><button class="dark wide" id="lookup">Find city</button><p>City searches use Open-Meteo. No GPS access needed.</p><div id="forecast" role="status"></div><a href="https://open-meteo.com/" rel="noopener" target="_blank">Weather & air quality by Open-Meteo ↗</a>';
    const box = $("#forecast"),
      city = $("#city"),
      lookup = $("#lookup");
    let revision = 0;
    const read = async (params) => {
      const res = await fetch("/api/weather?" + params);
      if (!res.ok) throw Error();
      return res.json();
    };
    async function select(place) {
      const job = ++revision;
      box.textContent = "Checking weather…";
      const coords = new URLSearchParams({
        lat: place.latitude,
        lon: place.longitude,
      });
      try {
        const air = read(coords + "&air=1").catch(() => null);
        const url =
          "https://api.open-meteo.com/v1/forecast?" +
          new URLSearchParams({
            latitude: Number(place.latitude).toFixed(2),
            longitude: Number(place.longitude).toFixed(2),
          }) +
          "&current=temperature_2m,wind_speed_10m&daily=precipitation_probability_max,temperature_2m_max&timezone=auto";
        const ctrl = new AbortController();
        const timeout = setTimeout(() => ctrl.abort(), 9000);
        const { current, daily } = await fetch(url, {
          signal: ctrl.signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
        })
          .then((res) => {
            if (!res.ok) throw Error();
            return res.json();
          })
          .catch(() => read(coords))
          .finally(() => clearTimeout(timeout));
        if (job !== revision) return;
        const label = [place.name, place.admin1, place.country]
          .filter(Boolean)
          .join(", ");
        box.innerHTML =
          '<div class="pitch"><small>' +
          esc(label) +
          "</small><h1>" +
          esc(current.temperature_2m) +
          " °C</h1><p>Wind " +
          esc(current.wind_speed_10m) +
          ' km/h · <span id="airReading">Checking air…</span></p><small>' +
          esc(current.time.replace("T", " ")) +
          " local time</small></div><h3>Daily high · Rain chance</h3>" +
          daily.time
            .map(
              (day, i) =>
                '<p class="row"><b>' +
                esc(
                  new Date(day + "T12:00:00").toLocaleDateString("en-IN", {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  }),
                ) +
                "</b><span>" +
                esc(daily.temperature_2m_max[i] ?? "—") +
                " °C · " +
                esc(daily.precipitation_probability_max[i] ?? "—") +
                "%</span></p>",
            )
            .join("");
        const aqi = (await air)?.current?.us_aqi;
        if (job === revision && box.isConnected)
          $("#airReading").textContent =
            aqi == null ? "AQI unavailable" : "US AQI " + aqi;
      } catch {
        if (job === revision)
          box.textContent = "Weather unavailable. Try again shortly.";
      }
    }
    lookup.onclick = async () => {
      const job = ++revision;
      if (city.value.trim().length < 2) {
        box.textContent = "Enter at least two characters.";
        return;
      }
      box.textContent = "Finding cities…";
      try {
        const { results = [] } = await read(
          new URLSearchParams({ city: city.value.trim() }),
        );
        if (job !== revision) return;
        box.textContent = results.length
          ? "Choose your location"
          : "No cities found. Try a nearby town.";
        for (const place of results) {
          const b = document.createElement("button");
          b.className = "wide";
          b.textContent = [place.name, place.admin1, place.country]
            .filter(Boolean)
            .join(", ");
          b.onclick = () => select(place);
          box.append(b);
        }
      } catch {
        if (job === revision)
          box.textContent = "City search unavailable. Please retry.";
      }
    };
    city.onkeydown = (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        lookup.click();
      }
    };
    $("#weatherClose").onclick = () => modal.close();
    modal.showModal();
  });
})();
