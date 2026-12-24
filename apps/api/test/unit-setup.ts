import { Logger } from '@nestjs/common';

// Keep unit-test output clean; assertions cover behaviour, not log lines.
Logger.overrideLogger(false);
