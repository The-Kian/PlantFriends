import firestore from "@react-native-firebase/firestore";

/** The spies behind `__mocks__/@react-native-firebase/firestore.js`. */
interface FirestoreSpies {
  _mockUpdate: jest.Mock;
  _mockBatchUpdate: jest.Mock;
  _mockBatchCommit: jest.Mock;
  _mockTransactionGet: jest.Mock;
  _mockTransactionUpdate: jest.Mock;
}

const spies = firestore as unknown as FirestoreSpies;

export const mockFirestore = {
  update: spies._mockUpdate,
  batchUpdate: spies._mockBatchUpdate,
  batchCommit: spies._mockBatchCommit,
  transactionGet: spies._mockTransactionGet,
  transactionUpdate: spies._mockTransactionUpdate,
};

/** An error as Firestore reports it, with its code. */
export const firestoreError = (code: string): Error & { code: string } =>
  Object.assign(new Error(`[firestore/${code}]`), {
    code: `firestore/${code}`,
  });
