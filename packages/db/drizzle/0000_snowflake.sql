CREATE SEQUENCE IF NOT EXISTS public.snowflake_id_seq;

CREATE OR REPLACE FUNCTION public.snowflake_id()
    RETURNS bigint
    LANGUAGE 'plpgsql'
AS $BODY$
DECLARE
    epoch bigint := 1288834974657;
    seq_id bigint;
    now_millis bigint;
    shard_id int := 1;
    result bigint:= 0;
BEGIN
    SELECT nextval('public.snowflake_id_seq') % 1024 INTO seq_id;

    SELECT FLOOR(EXTRACT(EPOCH FROM clock_timestamp()) * 1000) INTO now_millis;
    result := (now_millis - epoch) << 23;
    result := result | (shard_id << 10);
    result := result | (seq_id);
    RETURN result;
END;
$BODY$;
