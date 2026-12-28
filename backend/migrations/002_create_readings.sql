CREATE TABLE readings (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

	farm_id UUID NOT NULL,

	soil NUMERIC(5, 2) NOT NULL,

	temp NUMERIC(5, 2) NOT NULL,

	read_at TIMESTAMPTZ NOT NULL,

	CONSTRAINT soil_reading_valid
		CHECK (soil BETWEEN 0 AND 100),

	CONSTRAINT temp_reading_valid
		CHECK (temp BETWEEN -50 AND 100)
);

CREATE INDEX idx_readings_farm_id ON readings (farm_id);