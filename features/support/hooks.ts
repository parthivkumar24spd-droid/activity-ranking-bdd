import { AfterAll, Before, BeforeAll } from '@cucumber/cucumber';
import { stub } from './openMeteoStub';

BeforeAll(async () => { await stub.start(); });
AfterAll(async () => { await stub.stop(); });
Before(() => { stub.reset(); });
