CREATE TABLE alerts (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

	reading_id BIGINT NOT NULL
		REFERENCES readings(id),

	farm_id UUID NOT NULL,

	message TEXT NOT NULL,

	severity VARCHAR(20) NOT NULL,

	triggered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

	CONSTRAINT alerts_severity_valid
		CHECK (severity IN ('critical', 'warning', 'ok')),

	CONSTRAINT alerts_reading_unique
		UNIQUE (reading_id)
);

CREATE INDEX idx_alerts_farm_id 
	ON alerts (farm_id, triggered_at DESC);