CREATE TABLE push_subscriptions (
	id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

	farm_id UUID NOT NULL,

	device_id UUID NOT NULL,

	subs JSONB NOT NULL,

	created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

	CONSTRAINT push_subscriptions_farm_device_unique
	UNIQUE (farm_id, device_id)
);