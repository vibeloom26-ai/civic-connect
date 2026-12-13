# Dataset contracts

The foundation schema lives in [the initial migration](../../packages/database/migrations/001_foundation.sql). Each geography has a source, version, SRID 4326 multipolygon and synthetic flag. Two fictional polygons in the development fixture exercise ward boundaries. Department rows carry their source and synthetic flag. No import of operational records is enabled.
