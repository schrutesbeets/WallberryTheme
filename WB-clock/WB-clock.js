/* Magic Mirror - WallberryTheme <3
 * Module: WB-clock
 *
 * By JSC (@delightedCrow)
 * MIT Licensed.
 */
Module.register("WB-clock",{
	// Module config defaults.
	defaults: {
		timeFormat: config.timeFormat,
		hourMinuteFormat: null,
		dateTimeFormat: "dddd, MMMM Do",
		localCityName: null,
		otherCities: [],
		weatherApiKey: null,
		units: config.units,
		weatherUpdateInterval: 10 * 60 * 1000
	},

	updateTimer: null,
	weatherTimer: null,
	cityTemps: null,
	// Define required scripts.
	getScripts: function() {
		return ["moment.js", "moment-timezone.js"];
	},
	// Define styles.
	getStyles: function() {
		return ["WB-clock.css"];
	},

	getTemplate: function() {
		return "WB-clock.njk";
	},

	getTemplateData: function() {

		var now = moment();
		var timeData = {};
		timeData.cities = [];

		timeData.localTime = now.format(this.config.hourMinuteFormat);
		timeData.date = now.format(this.config.dateTimeFormat);
		timeData.ampm = now.format("a");

		const temps = this.cityTemps || {};
		for (let i = 0; i < this.config.otherCities.length; i++) {
			const cityCfg = this.config.otherCities[i];
			const city = {};
			city.name = cityCfg.name;
			const tz = cityCfg.timezone;
			city.time = now.tz(tz).format(this.config.hourMinuteFormat);
			city.ampm = now.tz(tz).format("a");
			city.temp = Object.prototype.hasOwnProperty.call(temps, i) ? temps[i] : null;
			timeData.cities.push(city);
		}

		return {
			config: this.config,
			timeData: timeData
		};
	},

	fetchCityTemperatures: function() {
		if (!this.config.weatherApiKey || !Array.isArray(this.config.otherCities)) {
			return;
		}

		for (let i = 0; i < this.config.otherCities.length; i++) {
			const cityCfg = this.config.otherCities[i];
			if (cityCfg.latitude == null || cityCfg.longitude == null) {
				continue;
			}

			const units = cityCfg.units || this.config.units;
			const url = `https://api.openweathermap.org/data/2.5/weather?lat=${encodeURIComponent(cityCfg.latitude)}&lon=${encodeURIComponent(cityCfg.longitude)}&units=${encodeURIComponent(units)}&appid=${encodeURIComponent(this.config.weatherApiKey)}`;

			fetch(url)
				.then(async (response) => {
					let jsonData = null;
					try {
						jsonData = await response.json();
					} catch (_e) {
						jsonData = null;
					}
					if (response.ok && jsonData && jsonData.main && typeof jsonData.main.temp === "number") {
						this.cityTemps[i] = Math.round(jsonData.main.temp);
						this.updateDom();
					} else {
						const msg = (jsonData && jsonData.message) ? jsonData.message : `HTTP ${response.status}`;
						Log.warn(`WB-clock: failed fetching weather for ${cityCfg.name}: ${msg}`);
					}
				})
				.catch((error) => {
					Log.warn(`WB-clock: network error fetching weather for ${cityCfg.name}: ${error.message}`);
				});
		}
	},

	start: function() {
		Log.info("Starting module: " + this.name);

		this.cityTemps = this.cityTemps || {};
		clearInterval(this.updateTimer);
		clearInterval(this.weatherTimer);
		this.updateTimer = null;
		this.weatherTimer = null;

		// Set locale.
		moment.locale(config.language);

		// if the user hasn't set a custom time format
		if (!this.config.hourMinuteFormat) {

			// then we try and choose an appropriate format based on MM2 config
			if (this.config.timeFormat == 12) {
				this.config.hourMinuteFormat = "h:mm";
			} else {
				this.config.hourMinuteFormat = "HH:mm";
			}
		}

		// Update clock every second
		this.updateTimer = setInterval(() => {
			this.updateDom();
		}, 1000);

		const hasCoordinates = Array.isArray(this.config.otherCities) &&
			this.config.otherCities.some((cityCfg) => cityCfg.latitude != null && cityCfg.longitude != null);
		if (this.config.weatherApiKey && hasCoordinates) {
			this.fetchCityTemperatures();
			const interval = Math.max(Number(this.config.weatherUpdateInterval) || (10 * 60 * 1000), 60 * 1000);
			this.weatherTimer = setInterval(() => {
				this.fetchCityTemperatures();
			}, interval);
		}
	},

	suspend: function() {
		Log.info("Suspending WB-clock...");
		clearInterval(this.updateTimer);
		clearInterval(this.weatherTimer);
		this.updateTimer = null;
		this.weatherTimer = null;
	},

	resume: function() {
		clearInterval(this.updateTimer);
		clearInterval(this.weatherTimer);
		this.updateTimer = null;
		this.weatherTimer = null;
		this.start();
	},

	nunjucksEnvironment: function() {
		if (this._nunjucksEnvironment !== null) {
			return this._nunjucksEnvironment;
		}

		var self = this;

		this._nunjucksEnvironment = new nunjucks.Environment(new nunjucks.WebLoader(this.file(""), {async: true, useCache: true}), {
			trimBlocks: true,
			lstripBlocks: true
		});

		return this._nunjucksEnvironment;
	}
});
